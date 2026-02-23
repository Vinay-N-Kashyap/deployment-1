from dotenv import load_dotenv
load_dotenv()
#!/usr/bin/env python3
"""
Flask API for Resume PDF Generation + ATS Enhancement
Uses Groq (free, server-side) to avoid CORS issues.
"""

from flask import Flask, request, send_file, jsonify
from flask_cors import CORS
from reportlab.lib.pagesizes import letter
from reportlab.lib import colors
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import inch
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, Image
from reportlab.lib.enums import TA_CENTER, TA_RIGHT
from io import BytesIO
import requests
import os
import json
import re
import html

app = Flask(__name__)

FRONTEND_URL = os.environ.get('FRONTEND_URL', 'http://localhost:3000')
CORS(app, origins=[FRONTEND_URL])

# ✅ Use Groq instead of Gemini — get free key at console.groq.com
GROQ_API_KEY = os.environ.get('GROQ_API_KEY', '')


def sanitize(text):
    if not text:
        return ''
    return html.escape(str(text))


# ─── ATS Resume Enhancer via Groq ─────────────────────────────────────────────
@app.route('/api/enhance-resume', methods=['POST'])
def enhance_resume():
    """Use Groq (free, server-side) to rewrite resume data in ATS-optimized way."""
    try:
        data = request.get_json()
        if not data:
            return jsonify({'error': 'No data provided'}), 400
        if not data.get('fullName') or not data.get('email'):
            return jsonify({'error': 'Name and email are required'}), 400
        if not GROQ_API_KEY:
            return jsonify({'error': 'GROQ_API_KEY not set on server. Add it to your .env or environment.'}), 500

        # Trim data to avoid large payloads
        trimmed = {
            'fullName':    data.get('fullName'),
            'email':       data.get('email'),
            'summary':     data.get('summary', ''),
            'experiences': (data.get('experiences') or [])[:4],
            'education':   (data.get('education') or [])[:3],
            'skills':      data.get('skills', {}),
            'projects':    (data.get('projects') or [])[:3],
        }

        prompt = f"""You are an expert ATS resume writer. Rewrite this resume to be fully ATS-optimized.

Rules:
- Use strong action verbs (Led, Built, Developed, Increased, Reduced, Managed, Delivered, etc.)
- Quantify achievements where possible (add realistic estimates if none given)
- Use industry-standard keywords naturally
- Keep descriptions concise and impactful (2-4 sentences per role)
- Professional summary should be 3-4 sentences highlighting key value proposition
- Skills should be comprehensive and keyword-rich
- Return ONLY valid JSON, no markdown, no explanation, no extra text

Input resume data:
{json.dumps(trimmed, indent=2)}

Return ONLY this exact JSON structure (no backticks, no markdown):
{{
  "summary": "enhanced 3-4 sentence professional summary",
  "experiences": [
    {{
      "role": "same role title",
      "company": "same company",
      "startDate": "same date",
      "endDate": "same date",
      "currentlyWorking": false,
      "description": "ATS-optimized description with action verbs and metrics"
    }}
  ],
  "education": [
    {{
      "degree": "same degree",
      "institution": "same institution",
      "year": "same year",
      "gpa": "same gpa",
      "description": "enhanced description"
    }}
  ],
  "skills": {{
    "technical": "enhanced comma-separated technical skills",
    "professional": "enhanced comma-separated professional skills",
    "personal": "enhanced comma-separated soft skills"
  }},
  "projects": [
    {{
      "name": "same name",
      "technologies": "same or enhanced technologies",
      "link": "same link",
      "description": "ATS-optimized project description with impact and technologies"
    }}
  ]
}}"""

        response = requests.post(
            'https://api.groq.com/openai/v1/chat/completions',
            headers={
                'Content-Type': 'application/json',
                'Authorization': f'Bearer {GROQ_API_KEY}'
            },
            json={
                'model': 'llama-3.1-8b-instant',   # fast, free, small = low token usage
                'max_tokens': 2000,
                'temperature': 0.4,
                'messages': [{'role': 'user', 'content': prompt}]
            },
            timeout=60
        )

        if not response.ok:
            err = response.json().get('error', {})
            return jsonify({'error': err.get('message', f'Groq error {response.status_code}')}), 502

        result = response.json()
        text = result.get('choices', [{}])[0].get('message', {}).get('content', '')

        # Strip any accidental markdown fences
        text = re.sub(r'```json\n?', '', text)
        text = re.sub(r'```\n?', '', text)
        text = text.strip()

        match = re.search(r'\{[\s\S]*\}', text)
        if not match:
            return jsonify({'error': 'Could not parse Groq response. Try again.'}), 502

        enhanced = json.loads(match.group(0))
        return jsonify(enhanced)

    except requests.exceptions.Timeout:
        return jsonify({'error': 'Groq request timed out. Try again.'}), 504
    except json.JSONDecodeError:
        return jsonify({'error': 'Groq returned invalid JSON. Try again.'}), 502
    except Exception as e:
        print(f"Enhance resume error: {e}")
        return jsonify({'error': str(e)}), 500


def create_resume_pdf(data):
    buffer = BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=letter,
        rightMargin=0.75 * inch,
        leftMargin=0.75 * inch,
        topMargin=0.75 * inch,
        bottomMargin=0.75 * inch
    )

    story = []
    styles = getSampleStyleSheet()

    title_style = ParagraphStyle(
        'CustomTitle',
        parent=styles['Heading1'],
        fontSize=24,
        textColor=colors.HexColor('#10b981'),
        spaceAfter=6,
        alignment=TA_CENTER,
        fontName='Helvetica-Bold'
    )
    subtitle_style = ParagraphStyle(
        'CustomSubtitle',
        parent=styles['Normal'],
        fontSize=10,
        textColor=colors.HexColor('#6b7280'),
        spaceAfter=12,
        alignment=TA_CENTER
    )
    heading_style = ParagraphStyle(
        'CustomHeading',
        parent=styles['Heading2'],
        fontSize=14,
        textColor=colors.HexColor('#10b981'),
        spaceAfter=6,
        spaceBefore=12,
        fontName='Helvetica-Bold'
    )
    subheading_style = ParagraphStyle(
        'CustomSubheading',
        parent=styles['Normal'],
        fontSize=11,
        fontName='Helvetica-Bold',
        spaceAfter=2,
        textColor=colors.HexColor('#1f2937')
    )
    body_style = ParagraphStyle(
        'CustomBody',
        parent=styles['Normal'],
        fontSize=10,
        textColor=colors.HexColor('#4b5563'),
        spaceAfter=6,
        leading=14
    )
    date_style = ParagraphStyle(
        'DateStyle',
        parent=styles['Normal'],
        fontSize=9,
        textColor=colors.HexColor('#6b7280'),
        alignment=TA_RIGHT
    )

    # Photo (base64 supported)
    if data.get('photoUrl'):
        try:
            photo_url = data['photoUrl']
            if photo_url.startswith('data:image'):
                import base64
                header, b64data = photo_url.split(',', 1)
                img_bytes = base64.b64decode(b64data)
                img_buffer = BytesIO(img_bytes)
            else:
                resp = requests.get(photo_url, timeout=3, stream=False)
                img_buffer = BytesIO(resp.content)
            img = Image(img_buffer, width=1 * inch, height=1 * inch)
            story.append(img)
        except Exception as e:
            print(f"Photo skipped: {e}")

    story.append(Paragraph(sanitize(data.get('fullName', 'Your Name')), title_style))
    story.append(Spacer(1, 6))

    contact_parts = []
    for key, label in [('email', 'Email'), ('phone', 'Phone'), ('address', 'Location')]:
        if data.get(key):
            contact_parts.append(f"{label}: {sanitize(data[key])}")
    if contact_parts:
        story.append(Paragraph(' | '.join(contact_parts), subtitle_style))

    link_parts = []
    if data.get('linkedin'):
        link_parts.append(f'<a href="{sanitize(data["linkedin"])}" color="#10b981">LinkedIn</a>')
    if data.get('portfolio'):
        link_parts.append(f'<a href="{sanitize(data["portfolio"])}" color="#10b981">Portfolio</a>')
    if link_parts:
        story.append(Paragraph(' | '.join(link_parts), subtitle_style))

    story.append(Spacer(1, 12))
    story.append(Table([['']], colWidths=[6.5 * inch], style=[
        ('LINEABOVE', (0, 0), (-1, 0), 2, colors.HexColor('#10b981'))
    ]))
    story.append(Spacer(1, 12))

    if data.get('summary'):
        story.append(Paragraph('PROFESSIONAL SUMMARY', heading_style))
        story.append(Paragraph(sanitize(data['summary']), body_style))
        story.append(Spacer(1, 12))

    if data.get('experiences'):
        story.append(Paragraph('WORK EXPERIENCE', heading_style))
        for exp in data['experiences']:
            if not exp.get('role') and not exp.get('company'):
                continue
            end = 'Present' if exp.get('currentlyWorking') else sanitize(exp.get('endDate', ''))
            row = [[
                Paragraph(f'<b>{sanitize(exp.get("role", ""))}</b>', subheading_style),
                Paragraph(f'{sanitize(exp.get("startDate", ""))} - {end}', date_style)
            ]]
            t = Table(row, colWidths=[4.5 * inch, 2 * inch])
            t.setStyle(TableStyle([('VALIGN', (0, 0), (-1, -1), 'TOP')]))
            story.append(t)
            story.append(Paragraph(f'<i>{sanitize(exp.get("company", ""))}</i>', body_style))
            if exp.get('description'):
                story.append(Paragraph(sanitize(exp['description']), body_style))
            story.append(Spacer(1, 8))

    if data.get('education'):
        story.append(Paragraph('EDUCATION', heading_style))
        for edu in data['education']:
            if not edu.get('degree') and not edu.get('institution'):
                continue
            row = [[
                Paragraph(f'<b>{sanitize(edu.get("degree", ""))}</b>', subheading_style),
                Paragraph(sanitize(edu.get('year', '')), date_style)
            ]]
            t = Table(row, colWidths=[4.5 * inch, 2 * inch])
            t.setStyle(TableStyle([('VALIGN', (0, 0), (-1, -1), 'TOP')]))
            story.append(t)
            story.append(Paragraph(f'<i>{sanitize(edu.get("institution", ""))}</i>', body_style))
            if edu.get('gpa'):
                story.append(Paragraph(f'GPA: {sanitize(edu["gpa"])}', body_style))
            if edu.get('description'):
                story.append(Paragraph(sanitize(edu['description']), body_style))
            story.append(Spacer(1, 8))

    skills_data = data.get('skills', {})
    if any(skills_data.get(k) for k in ['technical', 'professional', 'personal']):
        story.append(Paragraph('SKILLS', heading_style))
        for key, label in [('technical', 'Technical'), ('professional', 'Professional'), ('personal', 'Personal')]:
            if skills_data.get(key):
                story.append(Paragraph(f'<b>{label}:</b> {sanitize(skills_data[key])}', body_style))
        story.append(Spacer(1, 12))

    if data.get('projects'):
        story.append(Paragraph('PROJECTS', heading_style))
        for proj in data['projects']:
            if not proj.get('name'):
                continue
            if proj.get('link'):
                story.append(Paragraph(
                    f'<b>{sanitize(proj["name"])}</b> - <a href="{sanitize(proj["link"])}" color="#10b981">View</a>',
                    subheading_style
                ))
            else:
                story.append(Paragraph(f'<b>{sanitize(proj["name"])}</b>', subheading_style))
            if proj.get('technologies'):
                story.append(Paragraph(f'<i>Technologies: {sanitize(proj["technologies"])}</i>', body_style))
            if proj.get('description'):
                story.append(Paragraph(sanitize(proj['description']), body_style))
            story.append(Spacer(1, 8))

    if data.get('certificates'):
        story.append(Paragraph('CERTIFICATIONS', heading_style))
        for cert in data['certificates']:
            if not cert.get('name'):
                continue
            row = [[
                Paragraph(f'<b>{sanitize(cert["name"])}</b>', subheading_style),
                Paragraph(sanitize(cert.get('date', '')), date_style)
            ]]
            t = Table(row, colWidths=[4.5 * inch, 2 * inch])
            t.setStyle(TableStyle([('VALIGN', (0, 0), (-1, -1), 'TOP')]))
            story.append(t)
            if cert.get('issuer'):
                story.append(Paragraph(f'<i>{sanitize(cert["issuer"])}</i>', body_style))
            if cert.get('credentialId'):
                story.append(Paragraph(f'Credential ID: {sanitize(cert["credentialId"])}', body_style))
            story.append(Spacer(1, 8))

    if data.get('languages'):
        story.append(Paragraph('LANGUAGES', heading_style))
        lang_text = [
            f"{sanitize(l['language'])} ({sanitize(l.get('proficiency', 'Intermediate'))})"
            for l in data['languages'] if l.get('language')
        ]
        if lang_text:
            story.append(Paragraph(' | '.join(lang_text), body_style))
        story.append(Spacer(1, 12))

    if data.get('declaration'):
        story.append(Paragraph('DECLARATION', heading_style))
        story.append(Paragraph(sanitize(data['declaration']), body_style))

    doc.build(story)
    buffer.seek(0)
    return buffer


@app.route('/api/generate-resume-pdf', methods=['POST'])
def generate_resume_pdf():
    try:
        data = request.get_json()
        if not data:
            return jsonify({'error': 'No data provided'}), 400
        if not data.get('fullName') or not data.get('email'):
            return jsonify({'error': 'Name and email are required'}), 400

        pdf_buffer = create_resume_pdf(data)
        safe_name = re.sub(r'[^\w\s-]', '', data['fullName']).strip().replace(' ', '_')
        filename = f"{safe_name}_Resume.pdf"

        return send_file(
            pdf_buffer,
            mimetype='application/pdf',
            as_attachment=True,
            download_name=filename
        )
    except Exception as e:
        print(f"PDF error: {e}")
        return jsonify({'error': f'Failed to generate PDF: {str(e)}'}), 500


@app.route('/api/health', methods=['GET'])
def health_check():
    return jsonify({
        'status': 'healthy',
        'service': 'Resume PDF Generator',
        'groq_configured': bool(GROQ_API_KEY)
    })


if __name__ == '__main__':
    debug_mode = os.environ.get('FLASK_DEBUG', 'false').lower() == 'true'
    host = os.environ.get('FLASK_HOST', '127.0.0.1')
    port = int(os.environ.get('FLASK_PORT', '5000'))
    print(f"Starting on {host}:{port} (debug={debug_mode})")
    print(f"Groq API: {'✅ configured' if GROQ_API_KEY else '❌ GROQ_API_KEY not set!'}")
    app.run(debug=debug_mode, host=host, port=port)