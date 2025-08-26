import PizZip from 'pizzip';
import Docxtemplater from 'docxtemplater';
import { DOMParser } from '@xmldom/xmldom';
import fs from 'fs';
import path from 'path';

// Test template rendering
async function testTemplate() {
  try {
    // Read a test template
    const templatePath = path.join(process.cwd(), 'reports', 'report_type_0.docx');
    if (!fs.existsSync(templatePath)) {
      console.error('❌ Template not found:', templatePath);
      return;
    }

    const zip = new PizZip(fs.readFileSync(templatePath, 'binary'));
    const doc = new Docxtemplater(zip, {
      paragraphLoop: true,
      linebreaks: true,
      xmlParser: DOMParser
    });

    // Test data
    const testData = {
      first_name: 'John',
      last_name: 'Doe',
      date_of_birth: '01/01/1990',
      role: 'Test Role',
      site: 'Test Site',
      company: 'Test Company',
      referrer: 'Test Referrer',
      date: new Date().toLocaleDateString('en-AU'),
      responses: {},
      reportType: 0,
      drug_test_snippet: 'One or more of these medications may be detected on a standard workplace drug test.',
      image: 'ignored'
    };

    console.log('🔍 Testing template with data:', testData);

    // Try to render
    doc.render(testData);
    console.log('✅ Template rendered successfully');

    // Generate output
    const output = doc.getZip().generate({ type: 'nodebuffer' });
    const outputPath = path.join(process.cwd(), 'reports', 'generated', 'test_output.docx');
    
    // Ensure directory exists
    const outputDir = path.dirname(outputPath);
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }
    
    fs.writeFileSync(outputPath, output);
    console.log('✅ Test output saved to:', outputPath);

  } catch (error) {
    console.error('❌ Template test failed:', error);
  }
}

testTemplate();
