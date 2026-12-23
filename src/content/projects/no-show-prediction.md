---
title: "No-Show Prediction"
line: "Finds the patients most likely to miss tomorrow's appointment."
dot: "It predicts who won't turn up. My dentist would love this."
comments:   # Dot on the page of the project: at the top, beside the picture, at the results, at the end
  - "One in five appointments is missed. I have never missed one. I have never had one."
  - "Those three might not turn up tomorrow. I'm not judging. The model is."
  - "The riskiest fifth holds more than a quarter of the missed visits. Small list, useful list."
  - "He left the neighbourhood out, because it was unfair. I like him a little more now."
group: ai
order: 3
published: true
role: "Solo project, built with Claude Code"
tools: ["Python", "scikit-learn", "FastAPI", "Streamlit", "n8n"]
link: "https://github.com/mohamed-ali-505/appointment-no-show-prediction"
icon: calendar
---

## The problem

About one in five appointments in this dataset is missed. A clinic has limited time for reminders, so who should it contact first?

## What I built

A model trained on 71,406 appointments, a web app that explains each estimate, an API, and an n8n workflow that prepares reminders for high-risk patients.

## Key decisions

- Training uses earlier dates and testing uses later ones.
- Same-day bookings are left out. They would raise the score without helping the clinic.
- Neighbourhood is left out, because scoring people by where they live is unfair.

## Results on 17,280 appointments

| | Model | Waiting time only | Random |
|---|---|---|---|
| No-shows caught in the riskiest 20% | 27.5% | 23.2% | 20.0% |

## What did not work

The model is modest (ROC-AUC 0.599). It helps decide who to contact first, but it cannot say for certain who will miss a visit. Reminders were tested on a mock server, not on live Telegram.
