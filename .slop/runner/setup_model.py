"""One-time optional free local speech model download (no API key)."""
from pathlib import Path
import argparse
p=argparse.ArgumentParser(description=__doc__)
p.add_argument('--model',choices=['tiny','base','small'],default='base')
p.add_argument('--output',type=Path,default=Path(__file__).resolve().parent/'models'/'speech')
a=p.parse_args()
from huggingface_hub import snapshot_download
snapshot_download(repo_id='Systran/faster-whisper-'+a.model,local_dir=str(a.output))
print('Model installed:',a.output.resolve())
