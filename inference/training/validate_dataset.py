"""Validate a standard YOLO detection dataset before training."""
import argparse
import hashlib
from pathlib import Path

def validate(root: Path, classes: int):
    errors = []
    hashes = {}
    for split in ('train', 'val'):
        image_dir = root / 'images' / split
        label_dir = root / 'labels' / split
        if not image_dir.is_dir() or not label_dir.is_dir():
            errors.append(f'Missing image/label directories for {split}')
            continue
        images = [p for p in image_dir.rglob('*') if p.suffix.lower() in {'.jpg','.jpeg','.png'}]
        if not images:
            errors.append(f'No images in {split}')
        expected = set()
        positive = 0
        for image in images:
            label = label_dir / image.relative_to(image_dir).with_suffix('.txt')
            expected.add(label)
            digest = hashlib.sha256(image.read_bytes()).hexdigest()
            if digest in hashes:
                errors.append(f'Duplicate image: {image} and {hashes[digest]}')
            hashes[digest] = image
            if not label.exists():
                errors.append(f'Missing label: {label} (empty text is valid for negative examples)')
                continue
            for n, line in enumerate(label.read_text().splitlines(), 1):
                if not line.strip():
                    continue
                try:
                    parts = line.split()
                    if len(parts) != 5:
                        raise ValueError()
                    cls = int(parts[0])
                    x,y,w,h = map(float,parts[1:])
                    if not (0 <= cls < classes and 0 < w <= 1 and 0 < h <= 1 and
                            0 <= x-w/2+1e-5 and x+w/2 <= 1+1e-5 and
                            0 <= y-h/2+1e-5 and y+h/2 <= 1+1e-5):
                        raise ValueError()
                    positive += 1
                except ValueError:
                    errors.append(f'Invalid YOLO row {label}:{n}')
        for label in label_dir.rglob('*.txt'):
            if label not in expected:
                errors.append(f'Orphan label: {label}')
        if positive == 0:
            errors.append(f'No valid bounding boxes in {split}')
        print(f'{split}: {len(images)} images, {positive} valid boxes')
    return errors

if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('root', type=Path)
    parser.add_argument('--classes', type=int, required=True)
    args = parser.parse_args()
    errors = validate(args.root, args.classes)
    print('\n'.join(errors) if errors else 'Dataset layout and labels passed validation.')
    raise SystemExit(bool(errors))
