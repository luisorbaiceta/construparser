import { XMLParser } from 'fast-xml-parser';
import { evaluate } from 'mathjs';

class PrestoParser {
  constructor() {
    this.concepts = new Map();
    this.rootCode = null;
    this.metadata = {};
  }

  parse(xmlContent) {
    const parser = new XMLParser({
      ignoreAttributes: false,
      attributeNamePrefix: "@_",
      textNodeName: "#text",
      isArray: (name, jpath, isLeafNode, isAttribute) => {
        // Force these tags to be arrays
        return ["Concepto", "Relacion", "Linea"].indexOf(name) !== -1;
      }
    });

    const parsed = parser.parse(xmlContent);
    const presupuesto = parsed.Presupuesto || parsed.P; // Root can vary

    if (!presupuesto) throw new Error("No es un archivo Presto XML válido");

    this.processMetadata(presupuesto);
    // Presupuesto can have Conceptos directly or wrapped. 
    // Usually it is directly under Presupuesto.
    const conceptos = presupuesto.Conceptos ? presupuesto.Conceptos.Concepto : [];
    this.processConcepts(conceptos);
    
    return this.buildTree();
  }

  processMetadata(root) {
    const props = root.Propiedades || {};
    this.metadata = {
      owner: props.Propiedad || "Desconocido",
      date: props.Fecha || new Date().toISOString(),
      currency: props.Divisa || "EUR",
      generator: "Presto Import"
    };
  }

  processConcepts(rawConcepts) {
    if (!rawConcepts) return;

    // First pass: collect all concepts
    rawConcepts.forEach(c => {
      const code = c.Codigo;
      
      // Heuristic for root: if not set, take the first one. 
      // Better heuristic might be needed if the order isn't guaranteed.
      if (!this.rootCode) this.rootCode = code; 

      const concept = {
        code: code,
        unit: c.Unidad || "",
        summary: c.Resumen || "",
        price: parseFloat(c.Precio) || 0,
        type: "0", // Presto XML doesn't always have a strict type mapping like BC3
        description: c.Texto || "",
        children: [], 
        measurements: []
      };

      // 1. Hierarchy (Relaciones)
      if (c.Relaciones && c.Relaciones.Relacion) {
        c.Relaciones.Relacion.forEach(rel => {
          concept.children.push({
            code: rel.Codigo, // Pointer to child
            factor: parseFloat(rel.Factor) || 1
          });
        });
      }

      // 2. Measurements (Mediciones)
      if (c.Mediciones && c.Mediciones.Linea) {
        c.Mediciones.Linea.forEach(linea => {
            concept.measurements.push(this.normalizeMeasurement(linea));
        });
      }

      this.concepts.set(code, concept);
    });
    
    // Check for "implied" root if multiple top-level items exist or user suggestion applied?
    // For now, sticking to the standard logic of "first encountered" or specific Presto root logic.
    // Presto XML often puts the root concept first.
  }

  normalizeMeasurement(linea) {
    const evalField = (val) => {
        if (!val) return null;
        try { 
            // Replace comma with dot for JS evaluation
            return evaluate(String(val).replace(',', '.')); 
        } catch { return 0; }
    };

    const units = evalField(linea.Unidades);
    const length = evalField(linea.Longitud);
    const width = evalField(linea.Anchura);
    const height = evalField(linea.Altura);

    // Calculate line total
    const factors = [units, length, width, height].filter(v => v !== null);
    const lineTotal = factors.length > 0 ? factors.reduce((a, b) => a * b, 1) : 0;

    return {
      label: linea.Comentario || "",
      units, length, width, height,
      lineTotal: parseFloat(lineTotal.toFixed(4))
    };
  }

  buildTree() {
    if (!this.rootCode || !this.concepts.has(this.rootCode)) return null;

    const buildNode = (code) => {
      const item = this.concepts.get(code);
      if (!item) return null; // Broken reference handling
      
      const node = { ...item };

      // Calculate measurement total
      if (node.measurements.length > 0) {
          node.measurementTotal = node.measurements.reduce((acc, m) => acc + m.lineTotal, 0);
      }

      if (node.children && node.children.length > 0) {
        node.items = node.children.map(childRef => {
          const childNode = buildNode(childRef.code);
          if (childNode) {
            childNode.quantity = childRef.factor;
            childNode.total = childNode.price * childRef.factor;
            return childNode;
          }
          return null;
        }).filter(n => n !== null);
        delete node.children;
      }
      return node;
    };

    return {
      metadata: this.metadata,
      project: buildNode(this.rootCode)
    };
  }
}

export default PrestoParser;
