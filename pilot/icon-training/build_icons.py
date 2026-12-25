"""Build icons.npz from npm icon packages unpacked under pk/<package>/ (npm pack, then tar xzf)."""
import glob,re,os,random,collections,numpy as np,sys
from multiprocessing import Pool
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
from icons import svgs, draw
K={'search':'search magnifying-glass magnifier magnify magnifyingglass find','close':'x close cross xmark times cancel clear multiply x-mark dismiss e-remove',
'menu':'menu bars hamburger list-ul navicon three-bars burger menu-2 menu-hamburger menu-left menu-right hamburger-menu menu-3',
'left':'chevron-left arrow-left angle-left caret-left arrow-back arrow-back-ios chevron-back nav-arrow-left cheveron-left left keyboard-arrow-left arrow-ios-back arrow-left-s arrow-left-long arrow-narrow-left arrow-back-up',
'right':'chevron-right arrow-right angle-right caret-right arrow-forward arrow-forward-ios chevron-forward nav-arrow-right cheveron-right right keyboard-arrow-right arrow-ios-forward arrow-right-s arrow-right-long arrow-narrow-right',
'down':'chevron-down arrow-down angle-down caret-down expand-more nav-arrow-down cheveron-down down keyboard-arrow-down arrow-drop-down arrow-downward arrow-down-s arrow-ios-downward arrow-narrow-down triangle-down',
'up':'chevron-up arrow-up angle-up caret-up expand-less nav-arrow-up cheveron-up up keyboard-arrow-up arrow-drop-up arrow-upward arrow-up-s arrow-ios-upward arrow-narrow-up triangle-up',
'play':'play play-arrow player-play caret-right-play play-button','pause':'pause player-pause','cart':'cart shopping-cart cart-shopping basket shopping-basket basket-shopping bag shopping-bag bag-shopping cart-outline handbag cart-2 shopping-bag-2 shopping-cart-2',
'account':'user person account account-circle user-circle person-circle profile circle-user user-3 people-circle contact face account-box',
'language':'globe world language earth globe-2 public web translate translation','heart':'heart favorite favorite-border love','bookmark':'bookmark bookmarks bookmark-border',
'more':'more more-horizontal more-vertical dots ellipsis ellipsis-h ellipsis-v dots-vertical dots-horizontal more-vert more-horiz three-dots three-dots-vertical ellipsis-horizontal ellipsis-vertical dots-three dots-three-vertical kebab-horizontal overflow-menu-vertical overflow-menu-horizontal more-2',
'download':'download file-download tray-arrow-down cloud-download download-2 download-simple tray-download','upload':'upload file-upload cloud-upload upload-2 tray-arrow-up upload-simple tray-upload','copy':'copy content-copy files clipboard duplicate file-copy clone copy-simple',
'sun':'sun light-mode sunny white-balance-sunny brightness-high weather-sunny','moon':'moon dark-mode night bedtime moon-stars weather-night moon-waning-crescent','settings':'settings gear cog setting cog-6-tooth cog-8-tooth settings-3',
'share':'share share-2 share-alt share-social share-variant share-nodes share-network','filter':'filter funnel filter-alt filter-list filter-variant sliders tune options adjustments-horizontal','plus':'plus add plus-lg','minus':'minus remove dash subtract minus-lg',
'mail':'mail envelope email at-email letter mail-open','phone':'phone call telephone','calendar':'calendar calendar-today calendar-month date calendar-event calendar-days','home':'home house home-2 home-3 home-simple',
'info':'info information info-lg information-circle info-circle-outline','bell':'bell notifications notification bell-ring','mic':'mic microphone microphone-2 mic-none','volume':'volume volume-up volume-high volume-2 sound speaker-high speaker-wave volume-high volume-medium speaker-wave-2 speaker-wave-3',
'mute':'volume-off mute volume-mute volume-x speaker-x volume-3 speaker-slash volume-xmark volume-xmark speaker-x-mark sound-muted','fullscreen':'fullscreen maximize expand arrows-fullscreen maximize-2 arrows-maximize screen-full arrows-angle-expand open-in-full arrows-out',
'send':'send paper-plane send-2 paper-airplane','chat':'chat message comment message-circle chat-bubble message-square chatbox chatbubble chat-circle chat-dots chat-text','location':'location map-pin pin map-marker location-on place geo-alt location-dot location-pin geo map-marker-alt location-pin marker',
'edit':'edit pencil pen edit-2 create pen-to-square pencil-square edit-pencil','delete':'trash delete bin trash-2 trash-can trashcan trash-bin delete-bin','refresh':'refresh reload sync arrow-clockwise renew refresh-cw arrows-rotate rotate-cw arrow-rotate-right cached restart','check':'check checkmark done tick check-lg',
'external':'external-link open-in-new box-arrow-up-right launch external arrow-up-right-from-square link-external arrow-square-out external-link-alt open-new-window','facebook':'facebook facebook-f facebook-logo brand-facebook logo-facebook fb','instagram':'instagram brand-instagram logo-instagram instagram-logo',
'x-logo':'twitter-x x-twitter brand-x x-logo logo-x','twitter':'twitter brand-twitter logo-twitter twitter-logo','linkedin':'linkedin linkedin-in brand-linkedin logo-linkedin linkedin-logo linked-in','youtube':'youtube brand-youtube logo-youtube youtube-logo','tiktok':'tiktok brand-tiktok logo-tiktok tiktok-logo','github':'github brand-github logo-github github-logo github-alt mark-github',
'discord':'discord brand-discord logo-discord discord-logo','whatsapp':'whatsapp brand-whatsapp logo-whatsapp whatsapp-logo','pinterest':'pinterest brand-pinterest logo-pinterest pinterest-logo pinterest-p','apple':'apple brand-apple logo-apple apple-logo apple-inc apple-ios'}
NAME={n:k for k,v in K.items() for n in v.split()}
CL=sorted(K)+['other']
STY=r'(outline|outlined|filled|fill|line|solid|regular|bold|light|thin|duotone|sharp|rounded|round|circle|square|o|alt|twotone|two-tone|box|rectangle|small|large|big|sm|lg|xs|\d+px|(?:16|20|24|32|48))'
def cname(f,lib):
    s=os.path.splitext(os.path.basename(f))[0]
    s=re.sub(r'([a-z])([A-Z])',r'\1-\2',s).lower().replace('_','-').replace(' ','-')
    s=re.sub(r'^(bxs|bxl|bx|cil|cib|cis|cif|fa|si|gg)-','',s)
    if s in('search-minus','search-plus'):return s,None
    if s in NAME and not(lib=='simple-icons' and NAME[s] not in('facebook','instagram','x-logo','twitter','linkedin','youtube','tiktok','github','discord','whatsapp','pinterest','apple')):return s,NAME[s] if not(lib=='simple-icons' and s=='x') else 'x-logo'
    if lib=='simple-icons':return s,'x-logo' if s=='x' else 'other'
    b=s
    for _ in range(4):
        n=re.sub('-'+STY+'$','',re.sub('^'+STY+'-','',b))
        if n==b:break
        b=n
        if b in NAME:return b,NAME[b]
    ws=set(re.split('-',s))
    return b,None if ws&{'arrow','chevron','caret','angle','search','close','user','person','cart','globe','play','pause','menu','x','heart','bag','facebook','twitter','instagram','youtube','share','world','account','people','users','magnify','times','cross','list','navicon'} else 'other'
def one(a):
    f,lib,c,sw=a
    try:
        s=svgs(open(f,errors='ignore').read())
        im=draw(s[0],sw=sw) if s else None
    except Exception:im=None
    return im,lib,c
if __name__=='__main__':
    R=random.Random(0);J=[];oth=[]
    for d in sorted(os.listdir('pk')):
        lib=d.strip('_');seen=set()
        for f in glob.glob(f'pk/{d}/**/*.svg',recursive=True):
            if re.search(r'sprite|/(cif|flags?)/',f):continue
            _,c=cname(f,lib)
            if c is None:continue
            (oth if c=='other' else J).append((f,lib,c,.08))
    R.shuffle(oth);J+= [(f,l,c,w) for f,l,c,_ in J for w in(.05,.12)]+oth[:22000]
    print(len(J),collections.Counter(j[2] for j in J).most_common())
    with Pool(2) as p:X=p.map(one,J,chunksize=200)
    X=[x for x in X if x[0] is not None]
    np.savez_compressed('icons.npz',x=np.stack([a for a,_,_ in X]),lib=np.array([b for _,b,_ in X]),y=np.array([CL.index(c) for _,_,c in X]),cl=np.array(CL));print(len(X))
