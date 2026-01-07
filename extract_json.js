import ConstructionParser from './src/ConstructionParser.js';
import fs from 'fs';
import path from 'path';

const args = process.argv.slice(2);

if (args.length === 0) {
  console.log('Uso: node extract_json.js <archivo_origen> [archivo_destino]');
  process.exit(1);
}

const sourceFile = args[0];
const outputFile = args[1] || sourceFile.replace(path.extname(sourceFile), '.json');

try {
  if (!fs.existsSync(sourceFile)) {
    throw new Error(`El archivo no existe: ${sourceFile}`);
  }

  const buffer = fs.readFileSync(sourceFile);
  const result = ConstructionParser.parse(buffer, sourceFile);

  if (!result) {
    throw new Error('No se pudo procesar el archivo o el formato es inválido.');
  }

  // Aseguramos que el resultado contenga metadata y project
  const output = {
    metadata: result.metadata || {},
    project: result.project || {}
  };

  fs.writeFileSync(outputFile, JSON.stringify(output, null, 2), 'utf8');
  console.log(`\n✅ Éxito! JSON extraído correctamente en: ${outputFile}`);
  console.log(`Tipo detectado: ${ConstructionParser.detectType(buffer, sourceFile)}`);
  
} catch (error) {
  console.error(`\n❌ Error: ${error.message}`);
  process.exit(1);
}
