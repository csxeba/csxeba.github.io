---
layout: page
title: Lab
permalink: /lab/
stylesheet: stark
redirect_from:
  - /projects/
description: Games built with AI agents and open-source ML projects.
---

<section id="games" class="lab-section">
  <h2>Built with agents</h2>
  <div class="lab-grid">
    {% for g in site.data.lab.games %}
    {% include game-card.html game=g %}
    {% endfor %}
  </div>
</section>

<section id="ml-projects" class="lab-section">
  <h2>ML open source - click for a demo</h2>
  <div class="lab-grid">
    {% for p in site.data.lab.projects %}
    {% include project-card.html project=p %}
    {% endfor %}
  </div>
</section>
