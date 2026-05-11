#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
convert_docx_advanced.py - Enhanced DOCX to Markdown Converter
Preserves tracked changes, heading levels, and numbering.
"""

import zipfile
import lxml.etree as ET
import os
import sys
import re
import argparse

# Word XML namespaces
NSMAP = {
    'w': 'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
    'r': 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
}


def get_text_with_tracked_changes(paragraph_element):
    """
    Extract text from a paragraph, marking tracked changes.
    - Insertions are marked as [+text+]
    - Deletions are marked as [-text-]
    """
    parts = []
    
    # Process all children in order
    for elem in paragraph_element.iter():
        # Handle insertions
        if elem.tag == f"{{{NSMAP['w']}}}ins":
            ins_texts = elem.xpath('.//w:t/text()', namespaces=NSMAP)
            if ins_texts:
                ins_text = ''.join(ins_texts)
                if ins_text.strip():
                    parts.append(f"[+{ins_text}+]")
        
        # Handle deletions
        elif elem.tag == f"{{{NSMAP['w']}}}del":
            del_texts = elem.xpath('.//w:delText/text()', namespaces=NSMAP)
            if del_texts:
                del_text = ''.join(del_texts)
                if del_text.strip():
                    parts.append(f"[-{del_text}-]")
        
        # Handle regular text (not inside ins/del)
        elif elem.tag == f"{{{NSMAP['w']}}}t":
            # Check if this text is inside an insertion or deletion
            parent = elem.getparent()
            while parent is not None:
                if parent.tag in [f"{{{NSMAP['w']}}}ins", f"{{{NSMAP['w']}}}del"]:
                    break
                parent = parent.getparent()
            
            if parent is None:  # Not inside ins/del
                if elem.text:
                    parts.append(elem.text)
    
    return ''.join(parts)


def get_paragraph_style(paragraph_element):
    """Get the style name of a paragraph."""
    style_elem = paragraph_element.find('.//w:pStyle', namespaces=NSMAP)
    if style_elem is not None:
        return style_elem.get(f"{{{NSMAP['w']}}}val", "")
    return ""


def get_numbering_info(paragraph_element):
    """Get numbering information for a paragraph."""
    num_pr = paragraph_element.find('.//w:numPr', namespaces=NSMAP)
    if num_pr is not None:
        ilvl = num_pr.find('w:ilvl', namespaces=NSMAP)
        num_id = num_pr.find('w:numId', namespaces=NSMAP)
        if ilvl is not None and num_id is not None:
            level = int(ilvl.get(f"{{{NSMAP['w']}}}val", "0"))
            return level, num_id.get(f"{{{NSMAP['w']}}}val")
    return None, None


def style_to_heading_level(style_name):
    """Convert Word style name to heading level."""
    style_lower = style_name.lower()
    
    # Match patterns like "Heading 1", "Heading1", "heading 1"
    match = re.search(r'heading\s*(\d)', style_lower)
    if match:
        return int(match.group(1))
    
    # Vietnamese headings
    if 'tiêu đề' in style_lower or 'tieu de' in style_lower:
        match = re.search(r'(\d)', style_lower)
        if match:
            return int(match.group(1))
    
    return 0


def convert_docx_to_markdown(docx_path, include_tracked_changes=True):
    """
    Convert a DOCX file to Markdown with enhanced parsing.
    
    Args:
        docx_path: Path to the DOCX file
        include_tracked_changes: If True, mark insertions/deletions
    
    Returns:
        Markdown string
    """
    if not os.path.exists(docx_path):
        raise FileNotFoundError(f"File not found: {docx_path}")
    
    markdown_lines = []
    numbering_counters = {}  # Track numbering for each numId and level
    last_num_id = None
    
    with zipfile.ZipFile(docx_path, 'r') as z:
        # Read document.xml
        try:
            xml_content = z.read('word/document.xml')
        except KeyError:
            raise ValueError("Invalid DOCX file: missing word/document.xml")
        
        root = ET.fromstring(xml_content)
        
        # Find all paragraphs
        paragraphs = root.xpath('//w:p', namespaces=NSMAP)
        
        for para in paragraphs:
            style = get_paragraph_style(para)
            heading_level = style_to_heading_level(style)
            num_level, num_id = get_numbering_info(para)
            
            # Get text with tracked changes if requested
            if include_tracked_changes:
                text = get_text_with_tracked_changes(para)
            else:
                # Get plain text
                texts = para.xpath('.//w:t/text()', namespaces=NSMAP)
                text = ''.join(texts)
            
            text = text.strip()
            
            if not text:
                markdown_lines.append("")
                continue
            
            # Format as heading if applicable
            if heading_level > 0:
                markdown_lines.append(f"{'#' * heading_level} {text}")
            
            # Format as numbered list
            elif num_level is not None and num_id is not None:
                # Reset counter if numId changes
                if num_id != last_num_id:
                    numbering_counters = {}
                    last_num_id = num_id
                
                # Get or initialize counter for this level
                key = (num_id, num_level)
                if key not in numbering_counters:
                    numbering_counters[key] = 0
                numbering_counters[key] += 1
                
                # Create indent based on level
                indent = "    " * num_level
                number = numbering_counters[key]
                markdown_lines.append(f"{indent}{number}. {text}")
            
            else:
                last_num_id = None  # Reset numbering tracking
                markdown_lines.append(text)
    
    return '\n\n'.join(markdown_lines)


def check_has_tracked_changes(docx_path):
    """Check if a DOCX file has tracked changes."""
    try:
        with zipfile.ZipFile(docx_path, 'r') as z:
            xml_content = z.read('word/document.xml')
            root = ET.fromstring(xml_content)
            
            insertions = root.xpath('//w:ins', namespaces=NSMAP)
            deletions = root.xpath('//w:del', namespaces=NSMAP)
            
            return len(insertions) > 0 or len(deletions) > 0
    except Exception:
        return False


def main():
    parser = argparse.ArgumentParser(
        description='Enhanced DOCX to Markdown converter with tracked changes support'
    )
    parser.add_argument('input', help='Input DOCX file path')
    parser.add_argument('-o', '--output', help='Output Markdown file path (default: same name with .md)')
    parser.add_argument('--no-track', action='store_true', help='Ignore tracked changes')
    parser.add_argument('--check', action='store_true', help='Only check if file has tracked changes')
    
    args = parser.parse_args()
    
    input_path = args.input
    
    # Check mode
    if args.check:
        has_changes = check_has_tracked_changes(input_path)
        if has_changes:
            print("HAS_TRACKED_CHANGES")
            sys.exit(0)
        else:
            print("NO_TRACKED_CHANGES")
            sys.exit(1)
    
    # Convert mode
    output_path = args.output
    if not output_path:
        base_name = os.path.splitext(input_path)[0]
        output_path = f"{base_name}.md"
    
    try:
        markdown = convert_docx_to_markdown(input_path, not args.no_track)
        
        with open(output_path, 'w', encoding='utf-8') as f:
            f.write(markdown)
        
        print(f"✓ Converted: {os.path.basename(input_path)} -> {os.path.basename(output_path)}")
        
        if check_has_tracked_changes(input_path):
            print("  📝 Tracked changes preserved in output")
        
    except Exception as e:
        print(f"✗ Error: {e}", file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    main()
