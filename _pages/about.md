---
permalink: /
title: "Paul Pacaud"
excerpt: "About me"
author_profile: true
redirect_from: 
  - /about/
  - /about.html
---

I am a PhD student at <a href="https://www.di.ens.fr/willow/">INRIA Paris, ENS PSL</a> working at the intersection of Computer Vision, NLP, and Robotics. My recent work focuses on Multimodal Reasoning, Synthetic Data Generation, and Vision Language Action Models. I graduated from <a href="https://www.centralesupelec.fr/en">CentraleSupélec</a>, and did robotics research at <a href="https://ai.stanford.edu/">Stanford</a>.

I’ve worked in very diverse environments ranging from applied science in industry (quant trading @ Engie, cloud consulting @ PwC), product development in startup (startup @ Brio) and academic research (PhD studies @ Inria). Here are a few takeaways:

At <a href="https://brio.ink/">Brio</a>, the startup I co-founded, I built and deployed an AI-powered interview coaching platform for universities. Brio helps students get an interview (CV analysis, Linkedin analysis, Cold reach automation), and then helps you prep for this interview (interview simulation). Brio is now helping +20,000 students across +28 paying partner universities (among them HEC, Science Po, EDHEC, CentraleSupélec...).

At <a href="https://gems.engie.com/">Engie Trading</a>, I worked within the Power & Gas Trading desk. I helped to approximate hard constrained optimization problems on the Power Market, and deployed applied ML models on the Gas Market.

At <a href="https://www.di.ens.fr/willow/">Inria and École Normale Supérieure Paris</a>, I mostly work on VLMs for Robotic Manipulation, around three subtopics: Multimodal Reasoning, Synthetic Data Generation, and Vision Language Action Models.

Please feel free to reach out to me if you want to chat!

## Publications

{% if site.author.googlescholar %}
<p>You can also find my publications on my <a href="{{ site.author.googlescholar }}" target="_blank" rel="noopener">Google Scholar profile</a>.</p>
{% endif %}

{% include base_path %}

<div class="pub-list">
{% assign sorted_pubs = site.publications | sort: "date" | reverse %}
{% for post in sorted_pubs %}
  {% include publication-item.html %}
{% endfor %}
</div>