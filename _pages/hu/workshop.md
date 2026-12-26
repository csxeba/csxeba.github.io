---
ref: workshop
lang: hu
locale: hu_HU
layout: default
title: "AI-workshop cégeknek"
permalink: /hu/
stylesheet: stark
description: "Gyakorlatias AI-workshop cégeknek és csapatoknak: így adhattok át egész feladatokat az AI-nak, biztonságosan. Élő bemutatókkal, nálatok vagy online."
---
<div class="container workshop-page">
{% assign data = site.data.hu.workshop %}
{% include workshop/hero.html data=data %}
{% include workshop/shift.html data=data %}
{% include workshop/outcomes.html data=data %}
{% include workshop/instructor.html data=data %}
{% include workshop/format.html data=data %}
{% include workshop/faq.html data=data %}
{% include workshop/contact.html data=data %}
</div>
