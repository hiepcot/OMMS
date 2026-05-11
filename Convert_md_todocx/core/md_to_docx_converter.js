#!/usr/bin/env node

/**
 * MARKDOWN TO DOCX CONVERTER
 * Using docx-js library for high-quality output
 * Based on Anthropic's skill-docx best practices
 */

const fs = require('fs');
const path = require('path');
const { Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, 
        HeadingLevel, AlignmentType, BorderStyle, WidthType, ShadingType, 
        LevelFormat, PageBreak } = require('docx');

// Command line arguments
const args = process.argv.slice(2);
if (args.length === 0) {
    console.error('❌ Error: No input file specified');
    console.error('Usage: node md_to_docx_converter.js <input.md> [output.docx]');
    process.exit(1);
}

const inputFile = args[0];
const outputFile = args[1] || inputFile.replace(/\.md$/i, '.docx');

// Check if input file exists
if (!fs.existsSync(inputFile)) {
    console.error(`❌ Error: Input file not found: ${inputFile}`);
    process.exit(1);
}

console.log(`📄 Input:  ${path.basename(inputFile)}`);
console.log(`📝 Output: ${path.basename(outputFile)}`);
console.log('');

/**
 * Parse markdown content into structured elements
 */
function parseMarkdown(content) {
    const lines = content.split('\n');
    const elements = [];
    let currentTable = null;
    let inCodeBlock = false;
    let codeBlockContent = [];
    let codeBlockType = '';
    
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const trimmed = line.trim();
        
        // Handle code blocks
        if (trimmed.startsWith('```')) {
            if (!inCodeBlock) {
                // Start of code block
                inCodeBlock = true;
                codeBlockType = trimmed.substring(3).trim();
                codeBlockContent = [];
            } else {
                // End of code block
                inCodeBlock = false;
                
                // For mermaid/diagrams, add a note instead of code
                if (codeBlockType.match(/mermaid|diagram|graph|flowchart/i)) {
                    if (currentTable) {
                        elements.push(currentTable);
                        currentTable = null;
                    }
                    elements.push({ 
                        type: 'paragraph', 
                        text: '[Biểu đồ được bỏ qua trong phiên bản in]', 
                        italic: true,
                        color: '666666'
                    });
                } else if (codeBlockContent.length > 0) {
                    // For other code, add as code block
                    if (currentTable) {
                        elements.push(currentTable);
                        currentTable = null;
                    }
                    elements.push({
                        type: 'code',
                        language: codeBlockType,
                        content: codeBlockContent.join('\n')
                    });
                }
                codeBlockContent = [];
                codeBlockType = '';
            }
            continue;
        }
        
        if (inCodeBlock) {
            codeBlockContent.push(line);
            continue;
        }
        
        // End current table if we encounter non-table content
        if (currentTable && !trimmed.startsWith('|')) {
            elements.push(currentTable);
            currentTable = null;
        }
        
        // Parse line based on type
        if (trimmed.startsWith('# ') && !trimmed.startsWith('## ')) {
            // Heading 1
            elements.push({ type: 'heading1', text: trimmed.substring(2).trim() });
        }
        else if (trimmed.startsWith('## ') && !trimmed.startsWith('### ')) {
            // Heading 2
            elements.push({ type: 'heading2', text: trimmed.substring(3).trim() });
        }
        else if (trimmed.startsWith('### ') && !trimmed.startsWith('#### ')) {
            // Heading 3
            elements.push({ type: 'heading3', text: trimmed.substring(4).trim() });
        }
        else if (trimmed.startsWith('#### ') && !trimmed.startsWith('##### ')) {
            // Heading 4
            elements.push({ type: 'heading4', text: trimmed.substring(5).trim() });
        }
        else if (trimmed === '---' || trimmed === '___' || trimmed === '***') {
            // Horizontal rule
            elements.push({ type: 'separator' });
        }
        else if (trimmed.startsWith('|') && trimmed.endsWith('|')) {
            // Table row
            const cells = line.split('|').map(c => c.trim()).filter(c => c);
            
            // Skip separator lines (e.g., |---|---|)
            if (cells.every(c => c.match(/^[-:]+$/))) {
                continue;
            }
            
            if (!currentTable) {
                currentTable = { type: 'table', rows: [] };
            }
            currentTable.rows.push(cells);
        }
        else if (trimmed.match(/^[-*+]\s+\[[ x✅⬜]\]/)) {
            // Checkbox list item
            const checked = trimmed.includes('[x]') || trimmed.includes('[✅]');
            const text = trimmed.replace(/^[-*+]\s+\[[ x✅⬜]\]\s*/, '');
            elements.push({ type: 'checkbox', text: text, checked: checked });
        }
        else if (trimmed.match(/^[-*+]\s+/)) {
            // Bullet list item
            const text = trimmed.replace(/^[-*+]\s+/, '');
            elements.push({ type: 'bullet', text: text });
        }
        else if (trimmed.match(/^\d+\.\s+/)) {
            // Numbered list item
            const text = trimmed.replace(/^\d+\.\s+/, '');
            elements.push({ type: 'number', text: text });
        }
        else if (trimmed.startsWith('>')) {
            // Blockquote
            const text = trimmed.replace(/^>\s*/, '');
            elements.push({ type: 'quote', text: text });
        }
        else if (trimmed) {
            // Regular paragraph
            // Check if entire line is bold (metadata style)
            if (trimmed.startsWith('**') && trimmed.endsWith('**') && trimmed.split('**').length === 3) {
                elements.push({ 
                    type: 'paragraph', 
                    text: trimmed.replace(/\*\*/g, ''), 
                    bold: true 
                });
            } else {
                elements.push({ type: 'paragraph', text: trimmed });
            }
        }
        else {
            // Empty line - add spacing if appropriate
            if (elements.length > 0 && elements[elements.length - 1].type !== 'empty') {
                elements.push({ type: 'empty' });
            }
        }
    }
    
    // Add last table if exists
    if (currentTable) {
        elements.push(currentTable);
    }
    
    return elements;
}

/**
 * Clean text from markdown formatting and special characters
 */
function cleanText(text) {
    // Remove inline code
    text = text.replace(/`([^`]+)`/g, '$1');
    
    // Remove markdown bold/italic (but keep the text)
    text = text.replace(/\*\*\*([^\*]+)\*\*\*/g, '$1'); // Bold + Italic
    text = text.replace(/\*\*([^\*]+)\*\*/g, '$1');     // Bold
    text = text.replace(/\*([^\*]+)\*/g, '$1');         // Italic
    text = text.replace(/___([^_]+)___/g, '$1');        // Bold + Italic
    text = text.replace(/__([^_]+)__/g, '$1');          // Bold
    text = text.replace(/_([^_]+)_/g, '$1');            // Italic
    
    // Remove markdown links but keep text
    text = text.replace(/\[([^\]]+)\]\([^\)]+\)/g, '$1');
    
    // Remove images
    text = text.replace(/!\[([^\]]*)\]\([^\)]+\)/g, '');
    
    // Handle HTML tags
    text = text.replace(/<br\s*\/?>/gi, ' ');
    text = text.replace(/<[^>]+>/g, '');
    
    // Clean checkmarks
    text = text.replace(/✅/g, '[x]');
    text = text.replace(/⬜/g, '[ ]');
    
    // Remove excessive whitespace
    text = text.replace(/\s+/g, ' ').trim();
    
    return text;
}

/**
 * Parse inline formatting (bold, italic, etc.)
 */
function parseInlineFormatting(text) {
    const runs = [];
    let remaining = text;
    
    // Simple approach: just clean and return
    // For more complex parsing, we could implement a proper parser
    const cleanedText = cleanText(text);
    
    if (cleanedText) {
        runs.push(new TextRun({ text: cleanedText }));
    }
    
    return runs;
}

/**
 * Convert parsed elements to docx elements
 */
function createDocxElements(elements) {
    const docElements = [];
    
    for (const element of elements) {
        switch (element.type) {
            case 'heading1':
                docElements.push(
                    new Paragraph({
                        heading: HeadingLevel.HEADING_1,
                        children: parseInlineFormatting(element.text),
                        spacing: { before: 240, after: 120 }
                    })
                );
                break;
                
            case 'heading2':
                docElements.push(
                    new Paragraph({
                        heading: HeadingLevel.HEADING_2,
                        children: parseInlineFormatting(element.text),
                        spacing: { before: 200, after: 100 }
                    })
                );
                break;
                
            case 'heading3':
                docElements.push(
                    new Paragraph({
                        heading: HeadingLevel.HEADING_3,
                        children: parseInlineFormatting(element.text),
                        spacing: { before: 160, after: 80 }
                    })
                );
                break;
                
            case 'heading4':
                docElements.push(
                    new Paragraph({
                        heading: HeadingLevel.HEADING_4,
                        children: parseInlineFormatting(element.text),
                        spacing: { before: 120, after: 60 }
                    })
                );
                break;
                
            case 'paragraph':
                const textRuns = [];
                if (element.bold) {
                    textRuns.push(new TextRun({ 
                        text: cleanText(element.text), 
                        bold: true 
                    }));
                } else if (element.italic) {
                    textRuns.push(new TextRun({ 
                        text: cleanText(element.text), 
                        italics: true,
                        color: element.color || "666666"
                    }));
                } else {
                    textRuns.push(...parseInlineFormatting(element.text));
                }
                
                if (textRuns.length > 0) {
                    docElements.push(
                        new Paragraph({
                            children: textRuns,
                            spacing: { after: 120 }
                        })
                    );
                }
                break;
                
            case 'bullet':
                docElements.push(
                    new Paragraph({
                        children: parseInlineFormatting(element.text),
                        numbering: { reference: 'bullets', level: 0 },
                        spacing: { after: 80 }
                    })
                );
                break;
                
            case 'number':
                docElements.push(
                    new Paragraph({
                        children: parseInlineFormatting(element.text),
                        numbering: { reference: 'numbers', level: 0 },
                        spacing: { after: 80 }
                    })
                );
                break;
                
            case 'checkbox':
                const checkmark = element.checked ? '☑' : '☐';
                docElements.push(
                    new Paragraph({
                        children: [
                            new TextRun({ text: checkmark + ' ' }),
                            ...parseInlineFormatting(element.text)
                        ],
                        spacing: { after: 80 }
                    })
                );
                break;
                
            case 'quote':
                docElements.push(
                    new Paragraph({
                        children: parseInlineFormatting(element.text),
                        indent: { left: 720 },
                        spacing: { after: 120 },
                        border: {
                            left: {
                                color: "CCCCCC",
                                space: 1,
                                style: BorderStyle.SINGLE,
                                size: 12
                            }
                        }
                    })
                );
                break;
                
            case 'code':
                // Code block with gray background
                const codeLines = element.content.split('\n');
                for (const codeLine of codeLines) {
                    docElements.push(
                        new Paragraph({
                            children: [new TextRun({ 
                                text: codeLine || ' ',
                                font: 'Consolas',
                                size: 20
                            })],
                            shading: {
                                fill: 'F5F5F5',
                                type: ShadingType.CLEAR
                            },
                            spacing: { after: 0 }
                        })
                    );
                }
                // Add spacing after code block
                docElements.push(
                    new Paragraph({
                        children: [new TextRun({ text: '', size: 1 })],
                        spacing: { after: 120 }
                    })
                );
                break;
                
            case 'table':
                if (element.rows.length === 0) break;
                
                // Calculate column widths
                const numCols = element.rows[0].length;
                const colWidth = Math.floor(9360 / numCols); // 9360 DXA = content width with 1" margins
                
                const tableRows = element.rows.map((row, rowIndex) => {
                    const isHeader = rowIndex === 0;
                    const cells = row.map((cellText) => {
                        const border = { 
                            style: BorderStyle.SINGLE, 
                            size: 1, 
                            color: "CCCCCC" 
                        };
                        
                        return new TableCell({
                            children: [
                                new Paragraph({
                                    children: [
                                        new TextRun({ 
                                            text: cleanText(cellText), 
                                            bold: isHeader,
                                            size: isHeader ? 22 : 20,
                                            color: isHeader ? "FFFFFF" : "000000"
                                        })
                                    ],
                                    spacing: { after: 0 }
                                })
                            ],
                            borders: {
                                top: border,
                                bottom: border,
                                left: border,
                                right: border
                            },
                            shading: {
                                fill: isHeader ? "4472C4" : "FFFFFF",
                                type: ShadingType.CLEAR
                            },
                            margins: { 
                                top: 80, 
                                bottom: 80, 
                                left: 120, 
                                right: 120 
                            },
                            width: { 
                                size: colWidth, 
                                type: WidthType.DXA 
                            }
                        });
                    });
                    
                    return new TableRow({ children: cells });
                });
                
                docElements.push(
                    new Table({
                        rows: tableRows,
                        width: { 
                            size: 100, 
                            type: WidthType.PERCENTAGE 
                        },
                        columnWidths: Array(numCols).fill(colWidth),
                        margins: {
                            top: 120,
                            bottom: 240
                        }
                    })
                );
                break;
                
            case 'separator':
                docElements.push(
                    new Paragraph({
                        children: [new TextRun({ text: '', size: 1 })],
                        spacing: { before: 120, after: 120 },
                        border: {
                            bottom: {
                                color: "CCCCCC",
                                space: 1,
                                style: BorderStyle.SINGLE,
                                size: 6
                            }
                        }
                    })
                );
                break;
                
            case 'empty':
                // Small spacing for empty lines
                break;
        }
    }
    
    return docElements;
}

// Main conversion process
console.log('⏳ Đang đọc file...');
const markdownContent = fs.readFileSync(inputFile, 'utf8');

console.log('⏳ Đang phân tích cấu trúc markdown...');
const elements = parseMarkdown(markdownContent);
console.log(`✅ Phát hiện ${elements.length} phần tử`);

console.log('⏳ Đang tạo document Word...');
const doc = new Document({
    styles: {
        default: {
            document: {
                run: { 
                    font: "Arial", 
                    size: 24  // 12pt
                }
            }
        },
        paragraphStyles: [
            {
                id: "Heading1",
                name: "Heading 1",
                basedOn: "Normal",
                next: "Normal",
                quickFormat: true,
                run: { 
                    size: 32,      // 16pt
                    bold: true, 
                    font: "Arial", 
                    color: "2E5090" 
                },
                paragraph: { 
                    spacing: { before: 240, after: 120 }, 
                    outlineLevel: 0 
                }
            },
            {
                id: "Heading2",
                name: "Heading 2",
                basedOn: "Normal",
                next: "Normal",
                quickFormat: true,
                run: { 
                    size: 28,      // 14pt
                    bold: true, 
                    font: "Arial", 
                    color: "2E5090" 
                },
                paragraph: { 
                    spacing: { before: 200, after: 100 }, 
                    outlineLevel: 1 
                }
            },
            {
                id: "Heading3",
                name: "Heading 3",
                basedOn: "Normal",
                next: "Normal",
                quickFormat: true,
                run: { 
                    size: 26,      // 13pt
                    bold: true, 
                    font: "Arial", 
                    color: "1F3864" 
                },
                paragraph: { 
                    spacing: { before: 160, after: 80 }, 
                    outlineLevel: 2 
                }
            },
            {
                id: "Heading4",
                name: "Heading 4",
                basedOn: "Normal",
                next: "Normal",
                quickFormat: true,
                run: { 
                    size: 24,      // 12pt
                    bold: true, 
                    font: "Arial", 
                    color: "1F3864" 
                },
                paragraph: { 
                    spacing: { before: 120, after: 60 }, 
                    outlineLevel: 3 
                }
            }
        ]
    },
    numbering: {
        config: [
            {
                reference: "bullets",
                levels: [
                    {
                        level: 0,
                        format: LevelFormat.BULLET,
                        text: "•",
                        alignment: AlignmentType.LEFT,
                        style: {
                            paragraph: {
                                indent: { left: 720, hanging: 360 }
                            }
                        }
                    }
                ]
            },
            {
                reference: "numbers",
                levels: [
                    {
                        level: 0,
                        format: LevelFormat.DECIMAL,
                        text: "%1.",
                        alignment: AlignmentType.LEFT,
                        style: {
                            paragraph: {
                                indent: { left: 720, hanging: 360 }
                            }
                        }
                    }
                ]
            }
        ]
    },
    sections: [{
        properties: {
            page: {
                size: {
                    width: 12240,   // US Letter: 8.5 inches
                    height: 15840   // US Letter: 11 inches
                },
                margin: {
                    top: 1440,      // 1 inch
                    right: 1440,    // 1 inch
                    bottom: 1440,   // 1 inch
                    left: 1440      // 1 inch
                }
            }
        },
        children: createDocxElements(elements)
    }]
});

console.log('⏳ Đang xuất file DOCX...');
Packer.toBuffer(doc)
    .then(buffer => {
        fs.writeFileSync(outputFile, buffer);
        console.log('✅ Hoàn thành!');
        console.log('');
        console.log(`📁 File đã được tạo: ${outputFile}`);
        process.exit(0);
    })
    .catch(err => {
        console.error('❌ Lỗi khi tạo file:', err.message);
        process.exit(1);
    });
