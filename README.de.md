# Postiz Approvals von BM1

[English](README.md) · [Installation und Rückbau](INSTALL.md) · [Lizenz](LICENSE)

Mit diesem unabhängigen Add-on können Kunden einen Entwurf über den vorhandenen Postiz-Vorschaulink freigeben. Die Redaktion plant den Beitrag anschließend selbst ein. Die Erweiterung richtet sich an selbst betriebene Installationen mit einer Organisation und benötigt nginx sowie zwei PostgreSQL-Trigger.

## Gruppe einstellen

Im Kalender die Kanalliste ausklappen und den Stift neben der Gruppe anklicken. Als Administrator unter **Gruppennamen bearbeiten** die Freigabe einschalten und speichern. Alle Schalter sind bei der Neuinstallation aus.

- **Freigabefunktion aktivieren** zeigt den Button bei Entwürfen der Gruppe.
- **Freigabe vor Veröffentlichung erforderlich** blockiert neue Einplanungen ohne passende Zustimmung, auch über die API. Bereits eingeplante Beiträge bleiben bestehen.
- Bei Kommentaren und Freigaben lassen sich Benachrichtigungen getrennt aktivieren. Pro Feld bis zu 30 zusätzliche Adressen mit Komma, Semikolon oder Zeilenumbruch trennen. Jeder Empfänger erhält eine eigene Mail mit dem Vorschaulink.

![Beispiel für die Gruppeneinstellungen](docs/settings-de.png)

Bei neuen Beiträgen aus dem angebundenen Webeditor kann das Add-on den Ersteller erkennen. Bei alten Beiträgen, API- und MCP-Zugriffen oder bei Umgehung des Proxys kann die Zuordnung fehlen. Dann gehen E-Mails ausschließlich an die eingetragenen Empfänger.

## Entwurf freigeben

1. Text, Bilder, Zielkanal und Termin festlegen. Entwurf speichern und den Vorschaulink weitergeben.
2. Änderungswünsche über **Post** kommentieren. Wenn alles passt, **Freigeben** wählen, Namen prüfen und bestätigen. Zum Ausprobieren vor der Bestätigung **Abbrechen** wählen.
3. Vor dem Einplanen die Vorschau neu laden. Bei Änderungen erneut freigeben lassen. Jede Kanalversion einzeln prüfen. Nach einem Fehler erst den Kalender kontrollieren, da einzelne Kanäle bereits eingeplant sein können.

![Freigabedialog mit Beispieldaten](docs/review-de.png)

**Wichtig:** Jeder mit dem Link kann freigeben und den Namen sowie den Zeitpunkt sehen. Der Name ist eine Selbstauskunft. Die erste Bestätigung je Version bleibt gespeichert. Die Screenshots zeigen Testdaten.

Die Erweiterung hängt von der Oberfläche und dem Datenbankschema von Postiz ab. Nach Updates bitte die [Prüfschritte](INSTALL.md#verify) durchgehen.

<!-- bm1-verweise:start -->

## Weitere Projekte von BM1

| Projekt | Zweck |
| ------- | ------- |
| [Fedbk](https://github.com/BM1-de/fedbk-extension) | Website-Feedback mit Screenshot direkt aus dem Browser senden |
| [File No-Index](https://github.com/BM1-de/file_noindex) | Einzelne Dateien in TYPO3 von der Suchmaschinenindexierung ausschließen |
| [RatingStar TYPO3](https://github.com/BM1-de/ratingstar-typo3) | Das RatingStar-Siegel in TYPO3 einbinden |

## Über BM1

<a href="https://bm1.de"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/bm1/logo-bm1-negativ.svg"><img src="docs/bm1/logo-bm1.svg" alt="BM1" width="180"></picture></a>

Entwickelt und gepflegt von [BM1](https://bm1.de), der Baumgärtner Marketing GmbH aus
Bayreuth: Agentur für [Websites](https://bm1.de/websites/),
[Webentwicklung](https://bm1.de/webentwicklung/), [SEO](https://bm1.de/seo/) und
[individuelle digitale Lösungen](https://bm1.de/digitale-spezial-themen/). Wenn Sie Hilfe mit Postiz, Ihrer Website oder einer Schnittstelle brauchen,
[sprechen Sie uns an](https://bm1.de/kontakt/).

<!-- bm1-verweise:end -->
