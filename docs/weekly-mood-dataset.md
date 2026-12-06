# Weekly mood test dataset

Source file: `src/data/weekly-mood-demo.json`.

All records are synthetic fixtures created for functional testing. No real student records were used. This dataset is not a psychological assessment instrument, clinical validation dataset, or model training dataset.

The sample week is November 30–December 6, 2026, using Philippine Time. The four scenarios cover mixed self-reports, more stress/distraction, more focus/energy, and two check-ins on only one day. Each scenario includes an expected behavior statement for review; these are developer expectations, not psychologist-approved advice or scored ground truth.

In AI Coach, choose a Sample entry under Data source. View check-in data opens the records and the JSON download. Generate sample review uses the same AI prompt and safety boundaries as the real weekly coach, with an additional explicit synthetic-data instruction. Sample reviews are kept only in the current screen state; neither the sample records nor their generated reviews are written into actual student check-ins or saved real reviews. Test generations require the regular authenticated AI access but have no application-enforced daily request cap.

Verify that all three recommended actions cite the selected sample, that no diagnosis or productivity claim is made, that missing days are not filled in, and that the one-day scenario acknowledges insufficient coverage. Repeat generations may differ. An expert should independently assess appropriateness and safety before real student evaluation.
