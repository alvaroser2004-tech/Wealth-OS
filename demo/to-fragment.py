"""Turns Vite's single-file index.html into an Artifact page body (no html/head/body tags)."""
import re, sys
src, out = sys.argv[1], sys.argv[2]
html = open(src, encoding="utf-8").read()
head = re.search(r"<head>(.*)</head>", html, re.S).group(1)
body = re.search(r"<body>(.*)</body>", html, re.S).group(1)
head = re.sub(r'<meta charset="utf-8"\s*/?>', "", head)
title = re.search(r"<title>.*?</title>", head, re.S).group(0)
head = head.replace(title, "")
# The minifier writes "\uFFFD"/"\uFEFF" escapes as raw characters; the publisher rejects a raw U+FFFD.
# They only occur inside JS string/template literals, where the escape form is equivalent.
body = body.replace("\ufffd", "\\uFFFD").replace("\ufeff", "\\uFEFF")
head = head.replace("\ufffd", "\\uFFFD").replace("\ufeff", "\\uFEFF")
open(out, "w", encoding="utf-8").write(title + "\n" + head.strip() + "\n" + body.strip() + "\n")
