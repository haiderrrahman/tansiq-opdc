const fs = require('fs');
const { execSync } = require('child_process');
const { GoogleGenAI } = require('@google/genai');

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

const PROMPT_TEMPLATE = `The following React component file was corrupted by a runaway regex that removed everything from the string "if" to the end of the line. This means statements like 'if (something) {' were deleted, and words containing 'if' like 'justify-center', 'manifest', 'specific' were truncated to 'just', 'man', 'spec'.

Your job is to read the code, find the syntax errors or truncated lines, and repair them to make the file syntactically correct and logical. Look for lines that end abruptly with 'just', 'man', etc., or lines that are clearly missing a closing bracket or 'catch' statement due to a deleted 'if'.

IMPORTANT: DO NOT WRAP THE OUTPUT IN MARKDOWN CODEBLOCKS (\`\`\`tsx). Return ONLY the raw file string. Do not include any explanations. Do not rewrite the whole file, just fix the errors and keep the rest intact.

Code:
`;

async function main() {
  try {
    // Run linter to get failed files
    console.log('Running linter to find corrupted files...');
    let output = '';
    try {
      output = execSync('npx next lint', { encoding: 'utf-8' });
    } catch (e) {
      output = e.stdout || e.message;
    }
    
    const lines = output.split('\n');
    const filesToFix = new Set();
    
    for (const line of lines) {
      if (line.trim().startsWith('./src/') && line.endsWith('.tsx')) {
        filesToFix.add(line.trim());
      }
    }
    
    console.log(`Found ${filesToFix.size} corrupted files.`);
    
    for (const file of filesToFix) {
      if (file === './src/app/auth/login/page.tsx' || file === './src/app/layout.tsx' || file === './src/components/DashboardLayout.tsx') {
        console.log(`Skipping already fixed file: ${file}`);
        continue;
      }
      console.log(`Fixing ${file}...`);
      const originalCode = fs.readFileSync(file, 'utf-8');
      
      const response = await ai.models.generateContent({
        model: 'gemini-3.5-flash',
        contents: PROMPT_TEMPLATE + originalCode,
      });
      
      let fixedCode = response.text;
      if (fixedCode.startsWith('\`\`\`')) {
        fixedCode = fixedCode.replace(/^\`\`\`[a-z]*\\n/, '').replace(/\\n\`\`\`$/, '');
      }
      fs.writeFileSync(file, fixedCode, 'utf-8');
      console.log(`Saved fixed ${file}`);
      
      // small delay
      await new Promise(resolve => setTimeout(resolve, 2000));
    }
    
    console.log('All done! Run linter again to verify.');
  } catch (err) {
    console.error('Error during auto-fix:', err);
  }
}

main();
