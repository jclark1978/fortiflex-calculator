# FortiFlex Points Calculator

A FortiAgent skill that opens an interactive FortiFlex bill-of-materials builder as a Fortinet-branded artifact, then calculates daily and 365-day FortiFlex points through the FortiFlex connector.

- `fortiflex-points-calculator/` is the skill: `SKILL.md`, the calculator page and its data files, and `ffcalc-prep.js`.
- Requires the FortiFlex Connector skill: https://fortiagent.fortinet.com/skills/fortijeff/fortiflex
- Each skill release downloads its files from a branch pinned to that version (`fortiagent-v<version>`). Do not change a released branch; publish a new one.

## Package for import

FortiAgent imports skills as tar archives, not zip:

```
COPYFILE_DISABLE=1 tar --exclude='._*' -czf fortiflex-points-calculator.tgz fortiflex-points-calculator
```
