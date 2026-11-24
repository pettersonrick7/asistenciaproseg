# Payroll artifacts

- Renderer version: `payroll-artifact-v2`.
- Register template: `registro-nomina-v1`.
- Summary template: `resumen-nomina-v1`.
- Receipt template: `recibo-interno-nomina-v1`.

All payroll artifacts are derived from the selected immutable `payroll_snapshots.snapshot_data` value. The endpoints do not read live employee, attendance, payroll-line, or payroll-item tables to calculate a document. Totals and per-line concept totals are validated before rendering.

## PDF font

The server renderer embeds the Noto Sans Regular and Bold TrueType fonts through `@pdf-lib/fontkit`. The font files live in `fonts/`, are redistributed under the SIL Open Font License 1.1, and retain the license text in `fonts/OFL.txt`. Unicode text is normalized but is no longer reduced to WinAnsi; accented Spanish characters and other characters covered by Noto Sans are preserved.

## Checksums

`X-Artifact-Checksum` is the SHA-256 checksum of the returned file bytes. `X-Artifact-Snapshot-Checksum` is the checksum stored with the selected payroll snapshot. These values are separate: changing a renderer or template does not change the immutable payroll snapshot checksum.

Before any file is delivered, the server records an immutable `payroll_artifact_manifests` row with the artifact checksum, snapshot checksum, scope, renderer/template versions, employee count, actor and creation time. A manifest failure fails the download closed; the file is not returned untracked.
