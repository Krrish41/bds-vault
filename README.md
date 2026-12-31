<p align="center"><img src="favicon.svg" width="96" alt="BDS Clinical Vault icon"></p>

# BDS Clinical Vault

Exam notes for Third and Final Year BDS: **2,656 topics in 9 subjects**, written as 15-mark university answers. The Year IV notes name the book and page they come from.

**[Open the vault](https://krrish41.github.io/bds-vault/)**

If it helps you, please **star this repository**. It helps students find it.

## Subjects

| Year | Subject | Topics | Website | Notes (PDF) | Repository |
| :--- | :--- | ---: | :--- | :--- | :--- |
| III | **General Surgery** | 24 | [Open](https://krrish41.github.io/general-surgery/) | [Download](https://krrish41.github.io/general-surgery/General_Surgery_Master_Notes.pdf) | [GitHub](https://github.com/Krrish41/general-surgery) |
| III | **General Medicine** | 21 | [Open](https://krrish41.github.io/General-Medicine/) | [Download](https://krrish41.github.io/General-Medicine/General_Medicine_Master_Notes.pdf) | [GitHub](https://github.com/Krrish41/General-Medicine) |
| III | **Oral Pathology** | 21 | [Open](https://krrish41.github.io/Oral-Pathology/) | [Download](https://krrish41.github.io/Oral-Pathology/Oral_Pathology_Master_Notes.pdf) | [GitHub](https://github.com/Krrish41/Oral-Pathology) |
| IV | **Prosthodontics** | 266 | [Open](https://krrish41.github.io/prosthodontics/) | [Download](https://krrish41.github.io/prosthodontics/Prosthodontics_Master_Notes.pdf) | [GitHub](https://github.com/Krrish41/prosthodontics) |
| IV | **Oral and Maxillofacial Surgery** | 480 | [Open](https://krrish41.github.io/oral-surgery/) | [Download](https://krrish41.github.io/oral-surgery/Oral_Surgery_Master_Notes.pdf) | [GitHub](https://github.com/Krrish41/oral-surgery) |
| IV | **Periodontology** | 308 | [Open](https://krrish41.github.io/periodontology/) | [Download](https://krrish41.github.io/periodontology/Periodontology_Master_Notes.pdf) | [GitHub](https://github.com/Krrish41/periodontology) |
| IV | **Orthodontics** | 115 | [Open](https://krrish41.github.io/orthodontics/) | [Download](https://krrish41.github.io/orthodontics/Orthodontics_Master_Notes.pdf) | [GitHub](https://github.com/Krrish41/orthodontics) |
| IV | **Oral Medicine and Radiology** | 971 | [Open](https://krrish41.github.io/oral-medicine-radiology/) | [Download](https://krrish41.github.io/oral-medicine-radiology/Oral_Medicine_and_Radiology_Master_Notes.pdf) | [GitHub](https://github.com/Krrish41/oral-medicine-radiology) |
| IV | **Pedodontics** | 450 | [Open](https://krrish41.github.io/pedodontics/) | [Download](https://krrish41.github.io/pedodontics/Pedodontics_Master_Notes.pdf) | [GitHub](https://github.com/Krrish41/pedodontics) |

- **[General Surgery](https://krrish41.github.io/general-surgery/)**: Shock and bleeding, infections, wound healing, neck swellings, the thyroid, facial trauma, sutures, drains, grafts and anaesthesia.
- **[General Medicine](https://krrish41.github.io/General-Medicine/)**: Hepatitis and cirrhosis, heart disease, endocarditis, diabetes, leukaemias, kidney disease, infections, facial palsy and emergencies.
- **[Oral Pathology](https://krrish41.github.io/Oral-Pathology/)**: Odontogenic tumours and cysts, salivary gland disease, potentially malignant disorders and cancer, caries, infections, bone disease and forensic odontology.
- **[Prosthodontics](https://krrish41.github.io/prosthodontics/)**: Complete denture impressions and jaw relations, Kennedy classification and RPD design, crown and bridge preparation, implants, and maxillofacial prostheses.
- **[Oral and Maxillofacial Surgery](https://krrish41.github.io/oral-surgery/)**: Local and general anaesthesia, exodontia and impactions, space infections, jaw fractures, TMJ ankylosis, orthognathic surgery, and medical emergencies.
- **[Periodontology](https://krrish41.github.io/periodontology/)**: Gingiva and periodontium in health, plaque and calculus, pocket and bone loss patterns, indices, scaling and root planing, flap surgery, and regeneration.
- **[Orthodontics](https://krrish41.github.io/orthodontics/)**: Growth and development, Angle's classification, cephalometric analysis, anchorage and tooth movement, and removable, functional, and fixed appliances.
- **[Oral Medicine and Radiology](https://krrish41.github.io/oral-medicine-radiology/)**: Case history, ulcers and white lesions, orofacial pain, salivary gland and systemic disease, radiation physics, projections, and radiographic interpretation.
- **[Pedodontics](https://krrish41.github.io/pedodontics/)**: Behaviour management, eruption and growth, caries prevention and fluorides, pulp therapy in primary and young teeth, space maintainers, and dental trauma.

## What you can do

- **Pick a year.** Year III has 3 subjects and 66 topics; Year IV has 6 subjects and 2,590 topics. A progress line shows how far you are in each subject.
- **Search every topic** of all 9 subjects from one box (press `/`). British and American spelling both work, and small slips are caught.
- **Study tools for every subject:** Voice Walk reads the notes aloud. Exam, Spotters, Flashcards, Diagrams and the cheat sheet can be searched.
- **Quick reference:** laboratory values with the limits for treatment, and how the 15 marks are given in each subject.
- Your progress stays in your browser. There is no account. You can save it to a file and bring it back on another device.

These are study notes, not clinical guidance. Check every drug dose in a current formulary before using it on a patient.

## For developers

This repository holds the hub and the shared design of all ten sites.

```text
portal-core/design-tokens.json   names, colours, icons, books and marking schemes of every subject
portal-core/*.css                the look of every portal
portal-core/core-engine.js       side panel, search, lists, theme, timer and page addresses
portal-core/portal-app.js        the pages: a topic and its tabs, flashcards, exam, spotters, Voice Walk
portal-core/diagrams.js          light and dark drawings, zoom, hidden labels
portal-core/portal_build.py      building blocks shared by the portal build scripts
portal-core/*.woff2              the two site fonts (SIL Open Font License, see FONT-LICENSES.md)
update_hub_html.py               builds index.html, hub-topics.js, sw.js and favicon.svg
hub.css, hub.js                  the look and the workings of the hub page
*.min.css, *.min.js              built: the same files without comments, which is what the pages load
topics.snapshot.json             the topic list of all subjects
```

```bash
python update_hub_html.py    # rebuild the hub
python -m http.server        # then open http://localhost:8000
```

`index.html` and `hub-topics.js` are built files; change the script or the design file instead. Every push to `main` publishes the site through GitHub Pages.
