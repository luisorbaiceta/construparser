import { evaluate } from 'mathjs';

class Bc3Parser {
  constructor() {
    this.concepts = new Map();
    this.rootCode = null;
    this.metadata = {};
    this.parentsMap = new Map(); // childCode -> Set of parentCodes
  }

  ensureConcept(code) {
    if (!this.concepts.has(code)) {
      this.concepts.set(code, {
        code,
        unit: "",
        summary: "",
        price: 0,
        type: "0",
        description: "",
        children: [],
        measurements: []
      });
    }
    return this.concepts.get(code);
  }

  parse(rawContent) {
    const parts = rawContent.split('~');
    
    for (let i = 1; i < parts.length; i++) {
        const recordStr = parts[i].trim();
        if (!recordStr) continue;
        
        const type = recordStr.charAt(0);
        const fields = recordStr.substring(1).split('|').map(f => f.trim());
        
        this.processRecord(type, fields);
    }

    return this.buildTree();
  }

  processRecord(type, fields) {
    switch (type) {
      case 'V': this.parseVersion(fields); break;
      case 'K': this.parseGeneralInfo(fields); break;
      case 'C': this.parseConcept(fields); break;
      case 'D': this.parseDecomposition(fields); break;
      case 'T': this.parseText(fields); break;
      case 'M': this.parseMeasurement(fields); break;
    }
  }

  parseVersion(fields) {
    this.metadata.owner = fields[1] || "";
    this.metadata.date = fields[2] || "";
    this.metadata.encoding = "WINDOWS-1252";
  }

  parseGeneralInfo(fields) {
    if (fields[1] === 'OBRA') this.metadata.project = fields[2];
  }

  parseConcept(fields) {
    const code = fields[1];
    if (!code) return;
    
    if (!this.rootCode) this.rootCode = code;

    const concept = this.ensureConcept(code);
    concept.unit = fields[2] || "";
    concept.summary = fields[3] || "";
    concept.price = this.evaluateFormula(fields[4]);
    concept.type = fields[6] || "0";
  }

  parseDecomposition(fields) {
    const parentCode = fields[1];
    if (!parentCode) return;
    const parent = this.ensureConcept(parentCode);

    for (let i = 2; i < fields.length; i++) {
        const fieldContent = fields[i];
        if (!fieldContent) continue;

        const subItems = fieldContent.split(/\s+/);
        subItems.forEach(item => {
            if (!item) return;
            const parts = item.split('\\').filter(p => p !== '');
            if (parts.length === 0) return;
            
            const childCode = parts[0];
            const factorStr = parts.length > 1 ? parts[parts.length - 1] : "1";
            
            this.ensureConcept(childCode);
            parent.children.push({
                code: childCode,
                factor: this.evaluateFormula(factorStr) || 1
            });

            if (!this.parentsMap.has(childCode)) this.parentsMap.set(childCode, new Set());
            this.parentsMap.get(childCode).add(parentCode);
        });
    }
  }

  parseText(fields) {
    const c = this.ensureConcept(fields[1]);
    if (c) c.description += (c.description ? "\n" : "") + (fields[2] || "");
  }

  parseMeasurement(fields) {
    const codePath = fields[1];
    if (!codePath) return;
    
    const codeParts = codePath.split('\\');
    const code = codeParts[codeParts.length - 1];
    const concept = this.ensureConcept(code);

    for (let i = 2; i < fields.length; i++) {
        const f = fields[i];
        if (f && f.includes('\\')) {
            const parts = f.split('\\');
            const units = this.evaluateFormula(parts[0]);
            const length = this.evaluateFormula(parts[1]);
            const width = this.evaluateFormula(parts[2]);
            const total = parseFloat(fields[i+1]) || 0; 
            
            concept.measurements.push({
                label: "Medición",
                units, length, width, height: null,
                lineTotal: total || (units * (length || 1) * (width || 1))
            });
            break;
        }
    }
  }

  evaluateFormula(rawString) {
    if (!rawString) return 0;
    let formula = String(rawString).replace(/,/g, '.').trim();
    if (!isNaN(formula) && !isNaN(parseFloat(formula))) {
      return parseFloat(formula);
    }
    try {
      const result = evaluate(formula);
      return typeof result === 'number' && isFinite(result) ? result : 0;
    } catch (e) {
      return 0;
    }
  }

  buildTree() {
    const potentialRoots = [];
    for (const code of this.concepts.keys()) {
      if (!this.parentsMap.has(code)) {
        potentialRoots.push(code);
      }
    }

    let bestRoot = potentialRoots.find(code => this.concepts.get(code).summary !== "") || potentialRoots[0] || this.rootCode;

    if (!bestRoot || !this.concepts.has(bestRoot)) {
        return null;
    }

    const buildNode = (code, visited = new Set()) => {
      if (visited.has(code)) return null;
      visited.add(code);

      const item = this.concepts.get(code);
      if (!item) return null;
      const node = { ...item };

      if (node.measurements && node.measurements.length > 0) {
          const sum = node.measurements.reduce((acc, m) => acc + m.lineTotal, 0);
          node.measurementTotal = parseFloat(sum.toFixed(2));
      }

      if (node.children && node.children.length > 0) {
        node.items = node.children.map(childRef => {
          const childNode = buildNode(childRef.code, new Set(visited));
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

    return { metadata: this.metadata, project: buildNode(bestRoot) };
  }
}

export default Bc3Parser;