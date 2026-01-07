import Bc3Parser from './Bc3Parser.js';
import PrestoParser from './PrestoParser.js';
import PzuLoader from './PzuLoader.js';
import iconv from 'iconv-lite'; 

class ConstructionParser {
  
  /**
   * Parses any supported construction file
   * @param {Buffer} buffer - File buffer
   * @param {string} filename - Filename (optional, helps detection)
   */
  static parse(buffer, filename = '') {
    const fileType = this.detectType(buffer, filename);

    console.log(`Formato detectado: ${fileType}`);

    switch (fileType) {
      case 'BC3':
        // BC3 is often windows-1252 in Spain.
        const bc3Content = iconv.decode(buffer, 'windows-1252'); 
        return new Bc3Parser().parse(bc3Content);

      case 'PRESTO_XML':
        // XML is usually UTF-8
        return new PrestoParser().parse(buffer.toString('utf8'));

      case 'PRESTO_PZU':
        // Extract XML from ZIP and pass to Presto parser
        const xmlContent = PzuLoader.extractXml(buffer);
        return new PrestoParser().parse(xmlContent);

      default:
        throw new Error("Formato de archivo no soportado o desconocido.");
    }
  }

  static detectType(buffer, filename) {
    // 1. Extension detection (fast)
    if (filename.toLowerCase().endsWith('.bc3')) return 'BC3';
    if (filename.toLowerCase().endsWith('.pzu')) return 'PRESTO_PZU';
    
    // 2. Magic Bytes or content detection (robust)
    const startOfFile = buffer.slice(0, 50).toString('ascii');

    // BC3 starts with ~V
    if (startOfFile.includes('~V')) return 'BC3';

    // XML starts with < ?xml or <Presupuesto
    if (startOfFile.trim().startsWith('<')) return 'PRESTO_XML';

    // ZIP (PZU) starts with PK (0x50 0x4B)
    if (buffer[0] === 0x50 && buffer[1] === 0x4B) return 'PRESTO_PZU';

    return 'UNKNOWN';
  }
}

export default ConstructionParser;
