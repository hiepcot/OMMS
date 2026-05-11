# MarkItDown Converter

A simple Windows batch tool to convert PDF, DOCX, and PPTX files to Markdown using Microsoft MarkItDown.

## Quick Start

### Mode A: In-Place Conversion (Drag & Drop)
Drag a file onto `convert.bat` → Get .md file **right next to the original file**.

### Mode B: Batch Convert (Centralized)
1. Put files in `Input\` folder.
2. Double-click `convert.bat`.
3. All .md files appear in `Output\` folder.

### Mode C: AI Command 🤖
Just ask the AI: *"Convert this file to markdown"*. The AI will handle the conversion and save it in-place for you.

### Mode D: Enhanced DOCX Conversion 📝
For DOCX files with tracked changes, headings, or numbered lists:
- Preserves `[+inserted+]` and `[-deleted-]` text markers
- Maintains heading hierarchy (H1-H6)
- Formats numbered/bullet lists correctly

When you drag a DOCX file with tracked changes, you'll be prompted to choose:
- **[1] Standard Mode** - Fast, uses MarkItDown
- **[2] Enhanced Mode** - Preserves tracked changes

## Supported Formats
- PDF (.pdf)
- Word (.docx, .doc)
- PowerPoint (.pptx, .ppt)

## Requirements
- Python 3.10+
- MarkItDown package (already installed)

## Installation (if needed)
```powershell
pip install "markitdown[pdf, docx, pptx]"
```

## Verified
✅ Python 3.10.0  
✅ MarkItDown 0.1.4  
✅ Test conversion successful  

---

For Vietnamese instructions, see `HUONG_DAN_SU_DUNG.md`
