import torch,soundfile as sf,sys
from qwen_tts import Qwen3TTSModel
torch.set_num_threads(4); m=Qwen3TTSModel.from_pretrained('m',device_map='cpu',dtype=torch.float32)
D='A native American English male narrator in his thirties, General American accent. Warm, confident, friendly low baritone, clear studio diction, lively advertising delivery, medium-fast pace, no foreign accent.'
T='You asked AI to fix one line. It broke the whole project! Sound familiar? Kloster A.I. Studio works differently. By default, you see the change first. Then you decide: accept it, or not.'
for s in (1,2):
    torch.manual_seed(s); w,sr=m.generate_voice_design(text=T,language='English',instruct=D,max_new_tokens=220); sf.write(f'en{s}.wav',w[0],sr); print('ok',s,len(w[0])/sr,flush=True)
