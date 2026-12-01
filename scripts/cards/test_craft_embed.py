"""Guard belongs to the host; the master panel is independent of helper storage."""
from pathlib import Path
import unittest

from craft_embed import embed_craft

ROOT = Path(__file__).resolve().parents[2]


class CraftEmbedTests(unittest.TestCase):
    def test_independent_host_and_explicit_helper_guard(self):
        for name in ('Шпаргалка свитков.html', 'Шпаргалка кузнеца.html'):
            master = embed_craft(ROOT, name, 'master')
            self.assertIn('initCraft(r,()=>true)', master)
            self.assertNotIn('restoreRaw', master)
            self.assertNotIn('cloudResearchUnfinished', master)
            helper = embed_craft(ROOT, name, 'helper', can_save='()=>!restoreRaw()')
            self.assertIn('initCraft(r,()=>!restoreRaw())', helper)


if __name__ == '__main__':
    unittest.main()
