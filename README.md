<p align="center"><img src="favicon.svg" width="96" alt="BDS Clinical Vault icon"></p>

# BDS Clinical Vault

Exam notes for Third and Final Year BDS: **2,656 topics in 9 subjects**, each written as a 15-mark university answer with the book and page beside every fact.

**[Open the vault](https://krrish41.github.io/bds-vault/)**

If it helps you, please **star this repository**. It helps other students find it.

## Subjects

| Year | Subject | Topics | Website | Notes (PDF) | Repository |
| :--- | :--- | ---: | :--- | :--- | :--- |
| III | **General Surgery Pro** | 24 | [Open](https://krrish41.github.io/general-surgery/) | [Download](https://krrish41.github.io/general-surgery/General_Surgery_Master_Notes.pdf) | [GitHub](https://github.com/Krrish41/general-surgery) |
| III | **General Medicine Pro** | 21 | [Open](https://krrish41.github.io/General-Medicine/) | [Download](https://krrish41.github.io/General-Medicine/General_Medicine_Master_Notes.pdf) | [GitHub](https://github.com/Krrish41/General-Medicine) |
| III | **Oral Pathology Pro** | 21 | [Open](https://krrish41.github.io/Oral-Pathology/) | [Download](https://krrish41.github.io/Oral-Pathology/Oral_Pathology_Master_Notes.pdf) | [GitHub](https://github.com/Krrish41/Oral-Pathology) |
| IV | **Prosthodontics Pro** | 266 | [Open](https://krrish41.github.io/prosthodontics/) | [Download](https://krrish41.github.io/prosthodontics/Prosthodontics_Master_Notes.pdf) | [GitHub](https://github.com/Krrish41/prosthodontics) |
| IV | **Oral and Maxillofacial Surgery Pro** | 480 | [Open](https://krrish41.github.io/oral-surgery/) | [Download](https://krrish41.github.io/oral-surgery/Oral_Surgery_Master_Notes.pdf) | [GitHub](https://github.com/Krrish41/oral-surgery) |
| IV | **Periodontology Pro** | 308 | [Open](https://krrish41.github.io/periodontology/) | [Download](https://krrish41.github.io/periodontology/Periodontology_Master_Notes.pdf) | [GitHub](https://github.com/Krrish41/periodontology) |
| IV | **Orthodontics Pro** | 115 | [Open](https://krrish41.github.io/orthodontics/) | [Download](https://krrish41.github.io/orthodontics/Orthodontics_Master_Notes.pdf) | [GitHub](https://github.com/Krrish41/orthodontics) |
| IV | **Oral Medicine and Radiology Pro** | 971 | [Open](https://krrish41.github.io/oral-medicine-radiology/) | [Download](https://krrish41.github.io/oral-medicine-radiology/Oral_Medicine_and_Radiology_Master_Notes.pdf) | [GitHub](https://github.com/Krrish41/oral-medicine-radiology) |
| IV | **Pedodontics Pro** | 450 | [Open](https://krrish41.github.io/pedodontics/) | [Download](https://krrish41.github.io/pedodontics/Pedodontics_Master_Notes.pdf) | [GitHub](https://github.com/Krrish41/pedodontics) |

- **[General Surgery Pro](https://krrish41.github.io/general-surgery/)**: Surgical anatomy, wound healing, shock resuscitation, Parkland burns formula, cervical triangles, and thyroid oncology monographs.
- **[General Medicine Pro](https://krrish41.github.io/General-Medicine/)**: Internal medicine diagnostics: modified Duke criteria for IE, Jones criteria, viral hepatitis, diabetic ketoacidosis, and chairside pharmacotherapy.
- **[Oral Pathology Pro](https://krrish41.github.io/Oral-Pathology/)**: Microscopic H&E criteria, Vickers-Gorlin sign, Broders grading for OSCC, odontogenic cysts (OKC/KCOT), ameloblastoma variants, and caries histopathology.
- **[Prosthodontics Pro](https://krrish41.github.io/prosthodontics/)**: Complete denture impressions and jaw relations, Kennedy classification and RPD design, crown and bridge preparation, implants, and maxillofacial prostheses.
- **[Oral and Maxillofacial Surgery Pro](https://krrish41.github.io/oral-surgery/)**: Local and general anaesthesia, exodontia and impactions, space infections, jaw fractures, TMJ ankylosis, orthognathic surgery, and medical emergencies.
- **[Periodontology Pro](https://krrish41.github.io/periodontology/)**: Gingiva and periodontium in health, plaque and calculus, pocket and bone loss patterns, indices, scaling and root planing, flap surgery, and regeneration.
- **[Orthodontics Pro](https://krrish41.github.io/orthodontics/)**: Growth and development, Angle's classification, cephalometric analysis, anchorage and tooth movement, and removable, functional, and fixed appliances.
- **[Oral Medicine and Radiology Pro](https://krrish41.github.io/oral-medicine-radiology/)**: Case history, ulcers and white lesions, orofacial pain, salivary gland and systemic disease, radiation physics, projections, and radiographic interpretation.
- **[Pedodontics Pro](https://krrish41.github.io/pedodontics/)**: Behaviour management, eruption and growth, caries prevention and fluorides, pulp therapy in primary and young teeth, space maintainers, and dental trauma.

## What you can do

- **Pick a year.** Year III has 3 subjects and 66 topics; Year IV has 6 subjects and 2,590 topics. Progress is counted for each year on its own.
- **Search every topic** of all 9 subjects from one box (Ctrl + K).
- **Study tools for every subject:** Voice Walk, Exam Simulator, Spotters, Flashcards and Master Notes.
- **Quick Reference:** the marking scheme of each subject, chairside cutoffs and normal laboratory values.
- Your progress stays in your browser. There is no account.

These are study notes, not clinical guidance. Check every drug dose in a current formulary before using it on a patient.

## For developers

This repository holds the hub and the shared design of all ten sites.

```text
portal-core/design-tokens.json   names, colours, icons, books and marking schemes of every subject
portal-core/core-shell.css       the look of every portal
portal-core/core-engine.js       theme, timer, voice, search and page routing
portal-core/portal_build.py      building blocks shared by the portal build scripts
portal-core/*.woff2              the two site fonts (SIL Open Font License, see FONT-LICENSES.md)
update_hub_html.py               builds index.html, hub-topics.js and favicon.svg
topics.snapshot.json             the topic list of all subjects
```

```bash
python update_hub_html.py    # rebuild the hub
python -m http.server        # then open http://localhost:8000
```

`index.html` and `hub-topics.js` are built files; change the script or the design file instead. Every push to `main` publishes the site through GitHub Pages.
