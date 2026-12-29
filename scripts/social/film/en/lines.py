import torch,soundfile as sf
from qwen_tts import Qwen3TTSModel
torch.set_num_threads(4); m=Qwen3TTSModel.from_pretrained('b',device_map='cpu',dtype=torch.float32)
x,sr=sf.read('en2.wav'); sf.write('ref_en.wav',x[:int(10.6*sr)],sr)
p=m.create_voice_clone_prompt(ref_audio='ref_en.wav',ref_text='You asked AI to fix one line. It broke the whole project! Sound familiar? Kloster A.I. Studio works differently. By default, you see the change first.',x_vector_only_mode=False)
T={'a':'The AI runs a command. Do you even know which one?','b':'One click, and your project is gone!','c':'In Kloster A.I. Studio, by default the command waits for you.','d':'You see what will run, and how risky it is.','e':"Don't like it? Reject it, and your project is safe.",'z':'Kloster A.I. Studio. AI suggests. You decide.'}
for seed in (1,2):
    torch.manual_seed(seed); w,sr=m.generate_voice_clone(text=list(T.values()),language=['English']*len(T),voice_clone_prompt=p,max_new_tokens=75)
    for k,y in zip(T,w): sf.write(f'e{seed}_{k}.wav',y,sr)
    print('ok',seed,flush=True)
