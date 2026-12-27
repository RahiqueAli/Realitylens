from pathlib import Path
from zipfile import ZipFile,ZIP_DEFLATED
import sys
driver=Path('node_modules/@neondatabase/serverless')
with ZipFile(sys.argv[1],'w',ZIP_DEFLATED) as z:
    for path in ('index.mjs','api.js'):
        z.write(path)
    z.writestr('database.js',Path('database.js').read_text().replace('@neondatabase/serverless','./neon.mjs'))
    z.writestr('package.json','{"type":"module"}')
    z.write(driver/'index.mjs','neon.mjs')
    z.write(driver/'LICENSE','driver.LICENSE')
