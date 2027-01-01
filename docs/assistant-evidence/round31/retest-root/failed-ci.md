# Exact GitHub Actions failing-run excerpt

https://github.com/despaoy/zhixing-blog/actions/runs/53117827355/job/164486044256

Commit b9bcddb91896cc8c236f1915268a88bcdbfb9841. Selected relevant log lines, runner path stripped. Unit 59/59; browser 280/282; site smoke 6/6 (executed before browser, 25.398s). Do not count as full CI pass.

```
2027-01-01T09:13:59.5174460Z ℹ tests 59
2027-01-01T09:13:59.5175231Z ℹ pass 59
2027-01-01T09:13:59.5175565Z ℹ fail 0
2027-01-01T09:13:59.5175971Z ℹ cancelled 0
2027-01-01T09:13:59.5176365Z ℹ skipped 0
2027-01-01T09:19:48.8671153Z ✖ excerpt review: exact same-title sources, old titles, mixed notes, literal thought and keyboard Back 320 (512.610791ms)
2027-01-01T09:19:49.4144594Z ✖ excerpt review: exact same-title sources, old titles, mixed notes, literal thought and keyboard Back 1280 (549.853681ms)
2027-01-01T09:19:49.8639749Z ✔ excerpt review: unavailable, forged, incomplete, future versions retain literal quotes without a target (449.411735ms)
2027-01-01T09:19:51.1592226Z ✔ excerpt review: two real selection saves, JSON export, fresh-profile import and reload (1294.001029ms)
2027-01-01T09:19:52.1822205Z ✔ excerpt review: large group pages and long texts are available in full on deliberate expansion (1022.555167ms)
2027-01-01T09:19:52.8936189Z ✔ excerpt review: live authority changes group membership without broadening to a namesake (711.785125ms)
2027-01-01T09:19:52.9788529Z ℹ tests 282
2027-01-01T09:19:52.9789111Z ℹ pass 280
2027-01-01T09:19:52.9789338Z ℹ fail 2
2027-01-01T09:19:52.9789609Z ℹ cancelled 0
2027-01-01T09:19:52.9789857Z ℹ skipped 0
2027-01-01T09:19:52.9803813Z ✖ excerpt review: exact same-title sources, old titles, mixed notes, literal thought and keyboard Back 320 (512.610791ms)
2027-01-01T09:19:52.9804626Z   AssertionError [ERR_ASSERTION]: Expected values to be strictly equal:
2027-01-01T09:19:52.9805308Z   '0 篇笔记' !== '0 篇文章'
2027-01-01T09:19:52.9806180Z       at TestContext.<anonymous> (tests/excerpt-review.browser-cases.cjs:62:10)
2027-01-01T09:19:52.9809049Z     actual: '0 篇笔记',
2027-01-01T09:19:52.9809316Z     expected: '0 篇文章',
2027-01-01T09:19:52.9811787Z ✖ excerpt review: exact same-title sources, old titles, mixed notes, literal thought and keyboard Back 1280 (549.853681ms)
2027-01-01T09:19:52.9812487Z   AssertionError [ERR_ASSERTION]: Expected values to be strictly equal:
2027-01-01T09:19:52.9813053Z   '0 篇笔记' !== '0 篇文章'
2027-01-01T09:19:52.9813802Z       at TestContext.<anonymous> (tests/excerpt-review.browser-cases.cjs:62:10)
2027-01-01T09:19:52.9816791Z     actual: '0 篇笔记',
2027-01-01T09:19:52.9817031Z     expected: '0 篇文章',
2027-01-01T09:19:52.9883226Z ##[error]Process completed with exit code 1.
```
