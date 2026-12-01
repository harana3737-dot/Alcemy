from copy import deepcopy
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import registry
from document_paths import CARD_REGISTRY, markdown_path


class RegistryFallbackTests(unittest.TestCase):
    def test_changed_metadata_without_explanatory_note(self):
        card = deepcopy(next(c for c in registry.prepare_cards() if c['name'] == 'Невидимость'))
        for key in ('note', 'alt', 'mech', 'open'):
            card[key] = ''
        self.assertTrue(card['changed'])
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            with patch.object(registry, 'prepare_cards', return_value=[card]), patch.object(registry, 'ROOT', root):
                registry.main()
            path = markdown_path(root, CARD_REGISTRY)
            self.assertEqual(path, root / 'docs/development/Реестр расхождений с источниками.md')
            self.assertFalse((root / (CARD_REGISTRY + '.md')).exists())
            output = path.read_text()
            self.assertIn('намеренное: пересмотр уровней', output)


if __name__ == '__main__':
    unittest.main()
