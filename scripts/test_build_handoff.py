"""Проверки границ пакета передачи; без сети и записи в настоящий репозиторий."""
import base64
import hashlib
from pathlib import Path
import subprocess
import tempfile
import unittest
from unittest.mock import patch

from ci.build_handoff import enabled, handoff_records, blob_sha


class BuildHandoffTests(unittest.TestCase):
    def setUp(self):
        work = self.enterContext(tempfile.TemporaryDirectory())
        self.root = Path(work) / 'repo'
        self.copy = Path(work) / 'copy'
        self.root.mkdir()
        self.copy.mkdir()
        self.name = 'Книга.html'
        self.old = b'old'
        self.new = ('Новый HTML\n' * 1000).encode()
        (self.root / self.name).write_bytes(self.old)
        (self.copy / self.name).write_bytes(self.new)
        self.git('init')
        self.git('add', '--', self.name)
        self.git('-c', 'user.name=Test', '-c', 'user.email=test@example.invalid',
                 'commit', '-m', 'Baseline')
        self.sha = self.git('rev-parse', 'HEAD').strip()

    def git(self, *args):
        return subprocess.check_output(['git', *args], cwd=self.root, text=True,
                                       stderr=subprocess.DEVNULL)

    def package(self, stale=None, outputs=None, sha=None):
        return handoff_records(self.copy, self.root,
                               [self.name] if stale is None else stale,
                               {self.name} if outputs is None else outputs,
                               self.sha if sha is None else sha, 'book')

    def test_reconstruct_and_compare_git_hashes(self):
        manifest, *records, end = self.package()
        entry = manifest['files'][0]
        self.assertEqual(manifest['sha'], self.sha)
        self.assertEqual(entry['before'], self.git('hash-object', self.name).strip())
        self.assertEqual(base64.b64decode(''.join(x['data'] for x in records)), self.new)
        self.assertEqual(entry['after'], hashlib.sha1(
            f'blob {len(self.new)}\0'.encode() + self.new).hexdigest())
        self.assertEqual(entry['after'], blob_sha(self.new))
        self.assertEqual(entry['chunks'], len(records))
        self.assertEqual(end['count'], 1)
        self.assertEqual((self.root / self.name).read_bytes(), self.old)

    def test_reject_undeclared_removed_untracked_wrong_head_oversized(self):
        with self.assertRaises(ValueError):
            self.package(outputs=set())
        with self.assertRaises(ValueError):
            self.package(sha='a' * 40)
        (self.copy / 'new.html').write_text('new')
        with self.assertRaises(ValueError):
            self.package(stale=['new.html'], outputs={'new.html'})
        with patch('ci.build_handoff.MAX_BYTES', 1):
            with self.assertRaises(ValueError):
                self.package()
        (self.copy / self.name).unlink()
        with self.assertRaises(ValueError):
            self.package()
        self.assertEqual(self.package(stale=[]), [])

    def test_reject_symlink_and_binary_output(self):
        path = self.copy / self.name
        path.unlink()
        path.symlink_to(self.root / self.name)
        with self.assertRaises(ValueError):
            self.package()
        path.unlink()
        path.write_bytes(b'\xff')
        with self.assertRaises(UnicodeError):
            self.package()

    def test_only_dedicated_push_is_enabled(self):
        env = dict(GITHUB_ACTIONS='true', GITHUB_EVENT_NAME='push',
                   GITHUB_REF='refs/heads/codex/chatgpt-example', GITHUB_SHA=self.sha)
        self.assertTrue(enabled(env))
        for key, value in [('GITHUB_EVENT_NAME', 'pull_request'),
                           ('GITHUB_REF', 'refs/heads/main'), ('GITHUB_SHA', 'bad'),
                           ('GITHUB_ACTIONS', 'false')]:
            self.assertFalse(enabled(dict(env, **{key: value})))


if __name__ == '__main__':
    unittest.main()
