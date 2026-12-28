import sys,time,torch,soundfile as sf
from qwen_tts import Qwen3TTSModel
torch.set_num_threads(4); t=time.time()
m=Qwen3TTSModel.from_pretrained('m',device_map='cpu',dtype=torch.bfloat16 if '--bf' in sys.argv else torch.float32)
print('load',round(time.time()-t),flush=True)
TXT='Вы попросили нейросеть поправить одну строчку. А она сломала весь проект! Знакомо? В Клостер Эй-Ай Студио всё иначе. Сначала вы видите правку. И только потом решаете: принять её или нет. Клостер Эй-Ай Студио. Нейросеть предлагает. Решаете вы.'
D={
'm1':'Native Russian male commercial voice-over artist, about 35. Warm, confident, low-mid baritone, close studio microphone, smooth and friendly. Lively natural intonation with a slight smile, clear diction, like a premium technology brand advert. Medium pace.',
'f1':'Native Russian female commercial voice-over artist, about 30. Warm, bright, confident, modern and friendly, close studio microphone. Lively natural intonation with a light smile and a hint of irony, crisp diction, like a premium technology brand advert. Medium pace.',
'm2':'Молодой мужской голос, около 28 лет, профессиональный диктор рекламы. Живой, обаятельный, с лёгкой иронией и улыбкой, разговорная естественная интонация, чистая студийная запись, без акцента, бодрый темп.'}
for seed in (1,2):
    ks=list(D); torch.manual_seed(seed); t=time.time()
    w,sr=m.generate_voice_design(text=[TXT]*len(ks),language=['Russian']*len(ks),instruct=[D[k] for k in ks],max_new_tokens=420)
    for k,x in zip(ks,w): sf.write(f'{k}_{seed}.wav',x,sr); print(k,seed,round(len(x)/sr,1),flush=True)
    print('t',round(time.time()-t),flush=True)
