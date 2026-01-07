import AdmZip from 'adm-zip';

class PzuLoader {
  static extractXml(buffer) {
    const zip = new AdmZip(buffer);
    const zipEntries = zip.getEntries();

    // Search for the main XML file inside the ZIP.
    // It is usually the largest file or ends with .xml.
    let xmlEntry = zipEntries.find(entry => entry.entryName.match(/\.xml$/i));
    
    // Fallback: take the first file if no explicit .xml is found (common in old PZU)
    if (!xmlEntry && zipEntries.length > 0) {
        xmlEntry = zipEntries[0];
    }

    if (!xmlEntry) {
      throw new Error("El archivo PZU no contiene un XML válido.");
    }

    // Return content as text (UTF8 by default in modern Presto)
    return zip.readAsText(xmlEntry);
  }
}

export default PzuLoader;
