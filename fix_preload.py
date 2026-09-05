import sys, re

with open('src/App.tsx', 'r') as f:
    content = f.read()

content = re.sub(r"useGLTF\.preload\('.*?'\);\n?", "", content)

with open('src/App.tsx', 'w') as f:
    f.write(content)

print("Removed preload statements.")
