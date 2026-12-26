---
ref: workshop
layout: default
title: "AI workshop for teams"
permalink: /
stylesheet: stark
description: "A practical AI workshop for companies and teams: learn to hand whole tasks to AI, safely. Live demos, on-site or online, in English or Hungarian."
---
<div class="container workshop-page">
{% assign data = site.data.workshop %}
{% include workshop/hero.html data=data %}
{% include workshop/shift.html data=data %}
{% include workshop/outcomes.html data=data %}
{% include workshop/instructor.html data=data %}
{% include workshop/format.html data=data %}
{% include workshop/faq.html data=data %}
{% include workshop/contact.html data=data %}
</div>
