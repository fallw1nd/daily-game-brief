# Visual reference

[The front page](FRONT_PAGE.md) documents the daily reader, including the integrated weekly outlook. [Reading sample](READING_SAMPLE.md) preserves the earlier review notes. The hierarchy below describes the classic view. Use Phosphor icons consistently.

## Permanent Editorial Hierarchy

Treat the product as news, never a marketing landing page. Keep this type language stable across themes:

- L0 site chrome: 12px JetBrains Mono, weight 600, tabular figures.
- L1 edition H1: Inter with Noto Sans SC/system fallback, 40px desktop/32px mobile, weight 500, line-height 1.05.
- L2 section headings: 28px desktop/24px mobile, weight 600, line-height 1.2; 12px semantic-accent mono numbers.
- L3 story headlines: 22px desktop/19px mobile, weight 600, line-height 1.35; summaries 15.5px/1.75 near 65 characters per line.
- L3a story subject: game/product name at 18px desktop/17px mobile, weight 650, line-height 1.28, with a semantic-accent rule; it appears before the event headline.
- L4 evidence: 11–12px JetBrains Mono, line-height 1.5, muted text; semantic-accent links and active states.

Use `#000000`, `#FFFFFF`, `#A1A1AA`, and default `#EA580C` in dark mode; use warm paper `#F6F1E8`, ink `#1A1714`, and default `#B34200` in light mode. Reader-selectable cobalt, jade, violet, and rose accents may replace orange only through the approved `DESIGN.md` semantic tokens; typography and hierarchy never change with accent choice. Group with rules, columns, and spacing—not large rounded story cards. Ban promotional slogans and generic AI copy.

## Archive Titles, Themes & Search

Every manifest item needs a distinctive `archiveTitle` formatted `早报｜本期重磅事实`, `晚报｜本期重磅事实`, or `日报｜本期重磅事实` according to its `period`, plus a `leadEntryId` resolving to that story. Render the same `archiveTitle` as the edition page H1; never fall back to generic `游戏早报`, `游戏晚报`, or `游戏日报` when the field exists. Prefer a major game, publisher/platform decision, or widely discussed event; never overstate rumor status. Schema v2 archives store the same fields. Historical title corrections require explicit approval.

Maintain accessible dark/light themes with persistent keyboard-operable switching. Hide empty departments from content, directories, and top-level links. Archive rows represent editions; cross-edition search links results to their source edition and entry anchor.

Keep top navigation to `内容`, `日历`, and `归档`. Use `DAILY EDITION` as the nonnumeric masthead eyebrow and show `NO.###` only once in top chrome. Let edition H1 titles use the full available width and remain single-line when they fit. Reserve inset space for archive selection rails so they never overlap issue or date text.


## Daily reader

The default reader uses neutral paper, ink, one selected accent and a 6% accent wash. Reserve independent warning colours for factual status. Follow system light or dark mode until a reader makes a choice. The [October design notes](VISUAL_UPGRADE_20261003.md) describe the earlier palette. Use [the current front page](FRONT_PAGE.md) for layout and interaction checks. Content must be available before observer callbacks.

The daily reader includes PS蓝, NS红, XBOX绿 and 糖果粉 alongside 朱砂红, 深海蓝, 松林绿, 暮光紫 and 蔷薇红. The nine colour options reflow from three columns to one as space narrows. Provide a checkmark, a separate focus outline and a scrollable settings panel. Opening the five-colour classic view preserves the saved daily preference.

## Loading and motion

Keep one paper mark and a short translated status across the initial HTML, route and edition loading states. Present the content as soon as it is ready. Each loading state runs two 2.2-second paper cycles, with a final line delay of 200ms, and four 1.1-second scans. Keep a line available for the slow-connection notice after ten seconds. Respect reduced motion and keep the retry action usable at 320px. Classic entrance effects use CSS and a one-time observer on section rules.

## Reader chrome

Keep the date and issue number visible above the headlines. Use 内容, 日历, 风向 and 往期 for the four daily anchors. Keep search within direct reach on mobile. Make the issue number and Contents a single link at every width. Include the date inside the link on compact layouts. Keep its accessible name in visible reading order even when only the caret fits. The compact drawer groups Topics, language and appearance. Keep the four anchors and search outside the drawer. Render the directory on demand at `#edition-directory` and leave the edition notes at the foot of the page.

Give each story a single headline link with a real issue and story destination. Keep source links and selectable summaries independent. Use the same reading order for the one-column and two-column layouts, the directory and keyboard paging. A single release calendar spans the same page width as the adjacent Outlook. A filter should always change what a reader can see. Keep evidence and attribution when combining identical links. Preserve the subject of early issues when shortening results. Show the matching field or a relevant excerpt when the headline alone cannot explain a match. The date bar on a long archived calendar must leave room for focused links and deep-linked platforms.

Check [WCAG 2.2](https://www.w3.org/TR/WCAG22/) reflow, keyboard access, visible and unobscured focus, status messages, contrast and target size. The [ARIA combobox](https://www.w3.org/WAI/ARIA/apg/patterns/combobox/) guides topic selection. The active option stays mounted and composing text never commits a topic. Follow the [modal dialog pattern](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/) for the menu, directory, stories and citations. On dismissal, restore the opening row within the current viewport, including after rotation.
