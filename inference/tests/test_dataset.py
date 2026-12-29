import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from training.validate_dataset import validate

class DatasetTest(unittest.TestCase):
    def test_valid_then_invalid_labels(self):
        with TemporaryDirectory() as directory:
            root=Path(directory)
            for split in ('train','val'):
                (root/'images'/split).mkdir(parents=True)
                (root/'labels'/split).mkdir(parents=True)
                (root/'images'/split/'a.jpg').write_bytes(split.encode())
                (root/'labels'/split/'a.txt').write_text('0 0.5 0.5 0.2 0.3')
            self.assertEqual(validate(root,1),[])
            (root/'labels'/'val'/'a.txt').write_text('9 0.5 0.5 0.2 0.3')
            self.assertTrue(validate(root,1))
