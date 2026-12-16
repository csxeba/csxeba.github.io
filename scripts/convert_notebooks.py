#!/usr/bin/env python3
import os
import json
import base64
import re
from datetime import datetime

NOTEBOOKS_DIR = "_notebooks"
POSTS_DIR = "_posts"
IMAGES_DIR = os.path.join("assets", "images", "posts")

def slugify(text):
    text = text.lower()
    text = re.sub(r'[^a-z0-9]+', '-', text)
    return text.strip('-')

def process_notebook(notebook_path):
    print(f"Processing notebook: {notebook_path}")
    with open(notebook_path, 'r', encoding='utf-8') as f:
        nb = json.load(f)

    cells = nb.get('cells', [])
    if not cells:
        print(f"Warning: No cells found in {notebook_path}")
        return

    first_cell = cells[0]
    frontmatter = ""
    start_cell_idx = 0
    date_str = datetime.now().strftime("%Y-%m-%d")
    title_str = os.path.splitext(os.path.basename(notebook_path))[0].replace('_', ' ').title()

    # Check if first cell contains YAML frontmatter
    if first_cell.get('cell_type') == 'markdown':
        source_text = "".join(first_cell.get('source', []))
        if source_text.strip().startswith('---'):
            parts = source_text.strip().split('---', 2)
            if len(parts) >= 3:
                frontmatter = f"---\n{parts[1].strip()}\n---"
                start_cell_idx = 1
                
                # Parse date and title from frontmatter if available
                for line in parts[1].splitlines():
                    if line.startswith('date:'):
                        d_match = re.search(r'(\d{4}-\d{2}-\d{2})', line)
                        if d_match:
                            date_str = d_match.group(1)
                    elif line.startswith('title:'):
                        t_val = line.split('title:', 1)[1].strip().strip('"\'')
                        if t_val:
                            title_str = t_val

    if not frontmatter:
        frontmatter = f"---\nlayout: post\ntitle: \"{title_str}\"\ndate: {date_str}\ncategories: [Notebooks]\n---"

    base_name = os.path.splitext(os.path.basename(notebook_path))[0]
    slug = slugify(title_str)
    post_filename = f"{date_str}-{slug}.md"
    post_filepath = os.path.join(POSTS_DIR, post_filename)

    os.makedirs(POSTS_DIR, exist_ok=True)
    os.makedirs(IMAGES_DIR, exist_ok=True)

    markdown_lines = [frontmatter, ""]
    image_counter = 1

    for idx, cell in enumerate(cells[start_cell_idx:]):
        cell_type = cell.get('cell_type')
        source = "".join(cell.get('source', []))

        if cell_type == 'markdown':
            markdown_lines.append(source)
            markdown_lines.append("")
        elif cell_type == 'code':
            if source.strip():
                markdown_lines.append("```python")
                markdown_lines.append(source.strip())
                markdown_lines.append("```")
                markdown_lines.append("")

            # Process outputs for inline images
            outputs = cell.get('outputs', [])
            for out in outputs:
                data = out.get('data', {})
                for mime_type, content in data.items():
                    if mime_type in ['image/png', 'image/jpeg', 'image/jpg']:
                        ext = mime_type.split('/')[1]
                        if ext == 'jpeg':
                            ext = 'jpg'
                        
                        img_filename = f"{base_name}-img-{image_counter}.{ext}"
                        img_path = os.path.join(IMAGES_DIR, img_filename)

                        if isinstance(content, list):
                            content = "".join(content)
                        
                        img_data = base64.b64decode(content)
                        with open(img_path, 'wb') as img_f:
                            img_f.write(img_data)

                        rel_img_path = f"/assets/images/posts/{img_filename}"
                        markdown_lines.append(f"![{title_str} Chart {image_counter}]({rel_img_path})")
                        markdown_lines.append("")
                        image_counter += 1

    with open(post_filepath, 'w', encoding='utf-8') as pf:
        pf.write("\n".join(markdown_lines))

    print(f"Successfully generated post: {post_filepath} (Extracted {image_counter - 1} images)")

def main():
    if not os.path.exists(NOTEBOOKS_DIR):
        print(f"Notebooks directory '{NOTEBOOKS_DIR}' does not exist.")
        return

    notebook_files = [f for f in os.listdir(NOTEBOOKS_DIR) if f.endswith('.ipynb')]
    if not notebook_files:
        print("No Jupyter notebooks found to convert.")
        return

    for nb_file in notebook_files:
        process_notebook(os.path.join(NOTEBOOKS_DIR, nb_file))

if __name__ == "__main__":
    main()
