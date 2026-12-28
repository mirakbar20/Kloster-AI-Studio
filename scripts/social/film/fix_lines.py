import torch,soundfile as sf
from qwen_tts import Qwen3TTSModel
torch.set_num_threads(4)
m=Qwen3TTSModel.from_pretrained('b',device_map='cpu',dtype=torch.float32)
ref='Вы попросили нейросеть поправить одну строчку. А она сломала весь проект! Знакомо? В Клостер Эй-Ай Студио всё иначе. Сначала вы видите правку.'
x,sr=sf.read('m1_1.wav'); sf.write('ref.wav',x[:int(12.0*sr)],sr)
p=m.create_voice_clone_prompt(ref_audio='ref.wav',ref_text=ref,x_vector_only_mode=False)
T=['Вы попросили нейросеть поправить одну строчку.','Вы попросили нейро-сеть поправить одну строчку.','Нейросеть предлагает.','Нейро-сеть предлагает.']
for seed in (1,2,3):
    torch.manual_seed(seed); w,sr=m.generate_voice_clone(text=T,language=['Russian']*4,voice_clone_prompt=p,max_new_tokens=70)
    for i,y in enumerate(w): sf.write(f'c{i}_{seed}.wav',y,sr)
    print('ok',seed,flush=True)
