---
ref: cv
layout: default
title: CV
permalink: /cv/
stylesheet: stark
description: Curriculum Vitae of Csaba Gór — Senior Machine Learning Engineer & AI Researcher.
---

<div class="container page-container">
  <header class="cv-intro">
    <div class="cv-intro-identity">
      <img class="cv-avatar" src="{{ '/assets/img/csaba.jpg' | relative_url }}" alt="Csaba Gór" width="84" height="98" decoding="async">
      <div>
        <h1 class="cv-name">Csaba Gór</h1>
        <p class="cv-tagline">Senior Machine Learning Engineer, AI Researcher &amp; Workshop Instructor</p>
      </div>
    </div>
    <div class="cv-contact">
      <a href="mailto:{{ site.email }}">{{ site.email }}</a>
      <span class="meta-sep" aria-hidden="true">·</span>
      <span>{{ site.location }}</span>
      <span class="meta-sep" aria-hidden="true">·</span>
      <a href="https://github.com/{{ site.github_username }}" target="_blank" rel="noopener">github.com/{{ site.github_username }}</a>
      <span class="meta-sep" aria-hidden="true">·</span>
      <a href="{{ '/about/' | relative_url }}">About</a>
    </div>
  </header>

  <section class="cv-section cv-tldr">
    <h2 class="cv-section-title">About Me</h2>
    <blockquote class="about-callout">
      I am that AI guy in the team, who is always up-to-date with the latest papers on arXiv, always curious about what your new idea is and who won’t shut up about the latest methods we should try to use. I love to teach and mentor and I also thrive to learn and be mentored.
    </blockquote>
  </section>

  <section class="cv-section">
    <h2 class="cv-section-title">Experience</h2>
    <div class="timeline">
      <article class="timeline-item">
        <div class="timeline-head">
          <h3 class="timeline-role">Senior Machine Learning Engineer &amp; Researcher</h3>
          <span class="timeline-date">2023 – Present</span>
        </div>
        <p class="timeline-org">Turbine Ltd. <span>· Budapest, HUN</span></p>
        <ul class="timeline-bullets">
          <li>Worked on multiple Virtual Lab Projects: Target discovery, Clinical Positioning, ADC modeling.</li>
          <li>Parttook in major Virtual Cell Model architectural pivots.</li>
          <li>End-to-end ML work, including data ingestion, pipeline development, model training, evaluation and handover.</li>
          <li>Built expertise around the biomedical domain.</li>
        </ul>
      </article>

      <article class="timeline-item">
        <div class="timeline-head">
          <h3 class="timeline-role">Senior Deep Learning Engineer</h3>
          <span class="timeline-date">Feb 2018 – 2023</span>
        </div>
        <p class="timeline-org">Continental Deep Machine Learning Competence Center <span>· Budapest, HUN</span></p>
        <ul class="timeline-bullets">
          <li><strong>2021–2023:</strong> Senior Deep Learning Engineer in a CNN team. Responsible for the development of the AI/Computer Vision component of a front-facing smart camera system. Organized and oversaw IP Sprints exploring higher-risk ideas for innovation.</li>
          <li><strong>2020–2023:</strong> Oversee thesis works and mentor interns. Mentored student who finished 1st place in the international AI Driving Olympics Reinforcement Learning Contest in 2021. Resulting paper featured at 23rd ISMCR conference and published in peer-reviewed journal (<a href="https://arxiv.org/abs/2012.07461" target="_blank" rel="noopener">arXiv:2012.07461</a>).</li>
          <li><strong>2018–2021:</strong> Following state-of-the-art Deep Learning for Computer Vision. Patent application for original work in keypoint detection. Optimization for target Deep Learning accelerator hardware resulted in 2.5× increase in method runtime, along with a 15% increase in accuracy.</li>
        </ul>
      </article>

      <article class="timeline-item">
        <div class="timeline-head">
          <h3 class="timeline-role">Molecular Biologist</h3>
          <span class="timeline-date">Mar 2014 – Feb 2018</span>
        </div>
        <p class="timeline-org">Forensic Institute of the National Tax and Customs Administration <span>· Budapest, HUN</span></p>
        <ul class="timeline-bullets">
          <li>Development of DNA-based Forensic Analytic Methods for Biochemistry Laboratory. Research and installation of DNA-fingerprinting based method for tobacco cultivar identification.</li>
          <li>Processing of Institution's spectrography databases. Development of method to determine biological origin (species) of ethanol content of fruit spirits based on isotope ratio features (NMR, IR-MS).</li>
          <li>Coordination of biological and chemical sample processing workflows.</li>
        </ul>
      </article>
    </div>
  </section>

  <section class="cv-section">
    <h2 class="cv-section-title">Technical Skills</h2>
    <div class="skills-grid">
      {% assign skills = "Python:4,TensorFlow:5,PyTorch:5,NumPy:5,OpenCV:4,Docker:3,Scientific communication:4,Scaled Agile:4" | split: "," %}
      {% for item in skills %}
        {% assign parts = item | split: ":" %}
        {% assign skill_name = parts[0] %}
        {% assign rating = parts[1] | plus: 0 %}
        <div class="skill-row">
          <div class="skill-head">
            <span class="skill-name">{{ skill_name }}</span>
            <span class="skill-score">{{ rating }}/5</span>
          </div>
          <div class="skill-bars" role="img" aria-label="{{ skill_name }}: {{ rating }} out of 5">
            {% for i in (1..5) %}
              <span class="skill-seg{% if i <= rating %} is-filled{% endif %}"></span>
            {% endfor %}
          </div>
        </div>
      {% endfor %}
    </div>
  </section>

  <section class="cv-section">
    <h2 class="cv-section-title">Strengths</h2>
    <div class="strengths-group">
      <div>
        <p class="strengths-label">Professional &amp; Technical</p>
        <div class="pill-row">
          <span class="pill">Deep Learning</span>
          <span class="pill">Reinforcement learning</span>
          <span class="pill">Evolutionary algorithms</span>
          <span class="pill">Linux</span>
          <span class="pill">Mentoring</span>
          <span class="pill">Critical thinking</span>
          <span class="pill">Science</span>
          <span class="pill">Molecular Biology</span>
          <span class="pill">Agile</span>
        </div>
      </div>
      <div class="cv-personal">
        <p class="strengths-label">Personal</p>
        <p class="cv-personal-prose">
          Outside of work I’m a father of three, an amateur cook, and a guitar player. I’m open-minded, creative, and happiest when learning something new or helping others get excited about what they’re building.
        </p>
      </div>
    </div>
  </section>

  <section class="cv-section">
    <h2 class="cv-section-title">Education &amp; Certifications</h2>
    <div class="edu-grid">
      <article class="edu-card">
        <h3>Certified SAFe® 5.0 Scaled Agile</h3>
        <p class="edu-meta">Scrum Master · 2022</p>
      </article>
      <article class="edu-card">
        <h3>MSc in Biology</h3>
        <p class="edu-meta">Science University of Debrecen · 2016</p>
        <p class="edu-thesis"><em>Thesis:</em> Dynamic Modeling of Tumour Cell Cultures With Artificial Neural Networks</p>
      </article>
    </div>
  </section>
</div>
