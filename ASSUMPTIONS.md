# Assumptions

These defaults apply until the Accountant signs the rule matrix.

- D1 Payroll model A: base salary is the full weekly salary. Deductions include only `unjustified_absence` using `weeklySalary * absentDays / absenceDeductionDivisor`.
- D2 `holiday_not_worked` adds no extra pay.
- D3 `holiday_worked` adds one daily-rate premium.
- D4 Work on the fixed rest day adds one daily-rate premium.
- D5 Overtime multipliers have no code default. Overtime requires configured multipliers. The staging parameter set must use `2.0` and `3.0` with `provisional: true`.
- D6 A work day with no events and no absence case is `manual_review`, not a deduction.
- D7 Mid-period hires, terminations, and term changes are held out of the run. Proration is future work.
- D8 The default theme is dark; the theme toggle stays.
- Production payroll close remains disabled until an Accountant approves the rule matrix and a non-provisional parameter set exists.
