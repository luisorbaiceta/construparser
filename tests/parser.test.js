import ConstructionParser from '../src/ConstructionParser.js';
import fs from 'fs';
import path from 'path';

describe('ConstructionParser', () => {
    
    describe('Type Detection', () => {
        test('Should detect BC3 files', () => {
            const buffer = Buffer.from('~V|OWNER|DATE|');
            expect(ConstructionParser.detectType(buffer, 'test.bc3')).toBe('BC3');
        });

        test('Should detect Presto XML files', () => {
            const buffer = Buffer.from('<Presupuesto>');
            expect(ConstructionParser.detectType(buffer, 'test.xml')).toBe('PRESTO_XML');
        });

        test('Should detect Presto PZU files (by header)', () => {
            const buffer = Buffer.from([0x50, 0x4B, 0x03, 0x04]); // ZIP header
            expect(ConstructionParser.detectType(buffer, 'test.pzu')).toBe('PRESTO_PZU');
        });
    });

    describe('Presto XML Parsing', () => {
        const mockXml = `
        <Presupuesto>
            <Propiedades><Propiedad>Jest User</Propiedad></Propiedades>
            <Conceptos>
                <Concepto>
                    <Codigo>ROOT</Codigo>
                    <Resumen>Root Project</Resumen>
                    <Precio>1000</Precio>
                    <Relaciones>
                        <Relacion><Codigo>CHILD</Codigo><Factor>2</Factor></Relacion>
                    </Relaciones>
                </Concepto>
                <Concepto>
                    <Codigo>CHILD</Codigo>
                    <Resumen>Child Item</Resumen>
                    <Precio>100</Precio>
                </Concepto>
            </Conceptos>
        </Presupuesto>`;

        test('Should parse simple XML structure', () => {
            const parser = ConstructionParser.parse(Buffer.from(mockXml), 'test.xml');
            expect(parser.metadata.owner).toBe('Jest User');
            expect(parser.project.code).toBe('ROOT');
            expect(parser.project.price).toBe(1000);
            expect(parser.project.items).toHaveLength(1);
            expect(parser.project.items[0].code).toBe('CHILD');
            expect(parser.project.items[0].quantity).toBe(2);
            expect(parser.project.items[0].total).toBe(200); // 100 * 2
        });
    });

    describe('BC3 Parsing', () => {
        // We'll reuse the logic from our walkthrough test
        const mockBc3 = `~V|Jest Owner|2024|
~C|ROOT|u|Root Item|1000|
~D|ROOT|CHILD\\2
~C|CHILD|u|Child Item|50|
`;

        test('Should parse simple BC3 structure', () => {
             // Mock iconv to return the string directly for simple ASCII/UTF8 tests if needed
             // But since we use real iconv dependency, we should pass a buffer that decodes correctly using windows-1252
             const buffer = Buffer.from(mockBc3, 'binary'); // simplistic approach
             const parser = ConstructionParser.parse(buffer, 'test.bc3');
             
             expect(parser.metadata.owner).toBe('Jest Owner');
             expect(parser.project.code).toBe('ROOT');
             expect(parser.project.items).toHaveLength(1);
             expect(parser.project.items[0].code).toBe('CHILD');
             expect(parser.project.items[0].total).toBe(100);
        });

        test('Should handle multi-lines and backslashes (Regressions)', () => {
             const complexBc3 = `~V|Owner||
~C|ROOT|u|Root||
~D|ROOT
|C1\\1
\\C2\\1
~C|C1|u|Child 1|10|
~C|C2|u|Child 2|20|
`;
             const parser = ConstructionParser.parse(Buffer.from(complexBc3), 'complex.bc3');
             expect(parser.project.items).toHaveLength(2);
             expect(parser.project.items.map(i => i.code).sort()).toEqual(['C1', 'C2']);
        });
    });
});
