// Bhagavad Gita verses linked to board squares.
// dev = Devanagari, iast = transliteration, en / hi = meaning (paraphrased).
window.MOKSHA.GITA = (() => {
  const V = {
    '2.27': {
      dev: 'जातस्य हि ध्रुवो मृत्युर्ध्रुवं जन्म मृतस्य च ।\nतस्मादपरिहार्येऽर्थे न त्वं शोचितुमर्हसि ॥',
      iast: "jātasya hi dhruvo mṛtyur dhruvaṁ janma mṛtasya ca |\ntasmād aparihārye 'rthe na tvaṁ śocitum arhasi ||",
      en: 'For one who is born, death is certain; for one who dies, birth is certain. So do not grieve over what cannot be avoided.',
      hi: 'जो जन्मा है उसकी मृत्यु निश्चित है, और जो मरा है उसका जन्म निश्चित है। इसलिए जो टल नहीं सकता, उस पर शोक मत करो।',
    },
    '2.62': {
      dev: 'ध्यायतो विषयान्पुंसः सङ्गस्तेषूपजायते ।\nसङ्गात्सञ्जायते कामः कामात्क्रोधोऽभिजायते ॥',
      iast: "dhyāyato viṣayān puṁsaḥ saṅgas teṣūpajāyate |\nsaṅgāt sañjāyate kāmaḥ kāmāt krodho 'bhijāyate ||",
      en: 'Dwelling on the objects of the senses breeds attachment; from attachment comes desire, and from desire, anger.',
      hi: 'विषयों का चिंतन करने से उनमें आसक्ति होती है; आसक्ति से कामना जन्म लेती है, और कामना से क्रोध।',
    },
    '2.63': {
      dev: 'क्रोधाद्भवति सम्मोहः सम्मोहात्स्मृतिविभ्रमः ।\nस्मृतिभ्रंशाद् बुद्धिनाशो बुद्धिनाशात्प्रणश्यति ॥',
      iast: 'krodhād bhavati sammohaḥ sammohāt smṛti-vibhramaḥ |\nsmṛti-bhraṁśād buddhi-nāśo buddhi-nāśāt praṇaśyati ||',
      en: 'From anger comes delusion; from delusion, confused memory; from lost memory, the ruin of reason; and when reason is ruined, one is lost.',
      hi: 'क्रोध से मोह होता है, मोह से स्मृति भ्रमित होती है, स्मृति के नष्ट होने से बुद्धि का नाश होता है, और बुद्धि के नाश से मनुष्य गिर जाता है।',
    },
    '16.21': {
      dev: 'त्रिविधं नरकस्येदं द्वारं नाशनमात्मनः ।\nकामः क्रोधस्तथा लोभस्तस्मादेतत्त्रयं त्यजेत् ॥',
      iast: 'tri-vidhaṁ narakasyedaṁ dvāraṁ nāśanam ātmanaḥ |\nkāmaḥ krodhas tathā lobhas tasmād etat trayaṁ tyajet ||',
      en: 'Desire, anger and greed: these three are the gates of hell that destroy the self. Therefore, let all three go.',
      hi: 'काम, क्रोध और लोभ, ये तीन नरक के द्वार हैं जो आत्मा का नाश करते हैं; इसलिए इन तीनों को त्याग दो।',
    },
    '16.4': {
      dev: 'दम्भो दर्पोऽभिमानश्च क्रोधः पारुष्यमेव च ।\nअज्ञानं चाभिजातस्य पार्थ सम्पदमासुरीम् ॥',
      iast: "dambho darpo 'bhimānaś ca krodhaḥ pāruṣyam eva ca |\najñānaṁ cābhijātasya pārtha sampadam āsurīm ||",
      en: 'Hypocrisy, arrogance, pride, anger, harshness and ignorance: these, O Pārtha, mark one born to a demonic nature.',
      hi: 'दंभ, घमंड, अभिमान, क्रोध, कठोरता और अज्ञान: हे पार्थ, ये आसुरी स्वभाव में जन्मे व्यक्ति के लक्षण हैं।',
    },
    '3.37': {
      dev: 'काम एष क्रोध एष रजोगुणसमुद्भवः ।\nमहाशनो महापाप्मा विद्ध्येनमिह वैरिणम् ॥',
      iast: 'kāma eṣa krodha eṣa rajo-guṇa-samudbhavaḥ |\nmahāśano mahā-pāpmā viddhy enam iha vairiṇam ||',
      en: 'It is desire, it is anger, born of rajas: all-devouring and greatly sinful. Know this to be the enemy here.',
      hi: 'यह काम ही है, यह क्रोध ही है, जो रजोगुण से उत्पन्न होता है; यह कभी तृप्त न होने वाला और महापापी है। इसे ही यहाँ शत्रु जानो।',
    },
    '17.14': {
      dev: 'देवद्विजगुरुप्राज्ञपूजनं शौचमार्जवम् ।\nब्रह्मचर्यमहिंसा च शारीरं तप उच्यते ॥',
      iast: 'deva-dvija-guru-prājña-pūjanaṁ śaucam ārjavam |\nbrahmacaryam ahiṁsā ca śārīraṁ tapa ucyate ||',
      en: 'Honouring the divine, the twice-born, teachers and the wise; purity, straightforwardness, self-restraint and non-violence: this is called austerity of the body.',
      hi: 'देवता, द्विज, गुरु और ज्ञानियों का सम्मान, पवित्रता, सरलता, ब्रह्मचर्य और अहिंसा: इसे शरीर का तप कहा जाता है।',
    },
    '12.13': {
      dev: 'अद्वेष्टा सर्वभूतानां मैत्रः करुण एव च ।\nनिर्ममो निरहङ्कारः समदुःखसुखः क्षमी ॥',
      iast: 'adveṣṭā sarva-bhūtānāṁ maitraḥ karuṇa eva ca |\nnirmamo nirahaṅkāraḥ sama-duḥkha-sukhaḥ kṣamī ||',
      en: 'One who bears ill will to no being, who is friendly and compassionate, free from "mine" and from ego, even-minded in pain and pleasure, and forgiving.',
      hi: 'जो किसी प्राणी से द्वेष नहीं करता, सबका मित्र और करुणामय है, ममता और अहंकार से मुक्त है, सुख-दुःख में सम और क्षमाशील है।',
    },
    '2.47': {
      dev: 'कर्मण्येवाधिकारस्ते मा फलेषु कदाचन ।\nमा कर्मफलहेतुर्भूर्मा ते सङ्गोऽस्त्वकर्मणि ॥',
      iast: "karmaṇy evādhikāras te mā phaleṣu kadācana |\nmā karma-phala-hetur bhūr mā te saṅgo 'stv akarmaṇi ||",
      en: 'Your right is to action alone, never to its fruits. Do not let the fruit be your motive, nor cling to inaction.',
      hi: 'तुम्हारा अधिकार केवल कर्म पर है, उसके फलों पर कभी नहीं। कर्मफल को अपना हेतु मत बनाओ, और अकर्म में भी तुम्हारी आसक्ति न हो।',
    },
    '17.20': {
      dev: 'दातव्यमिति यद्दानं दीयतेऽनुपकारिणे ।\nदेशे काले च पात्रे च तद्दानं सात्त्विकं स्मृतम् ॥',
      iast: "dātavyam iti yad dānaṁ dīyate 'nupakāriṇe |\ndeśe kāle ca pātre ca tad dānaṁ sāttvikaṁ smṛtam ||",
      en: 'A gift given simply because it is right to give, to one who cannot repay, at the right place and time and to a worthy person: that gift is sāttvic.',
      hi: 'जो दान "देना कर्तव्य है" इस भाव से, बदले की आशा के बिना, उचित स्थान, समय और पात्र को दिया जाता है, वह सात्त्विक दान है।',
    },
    '9.30': {
      dev: 'अपि चेत्सुदुराचारो भजते मामनन्यभाक् ।\nसाधुरेव स मन्तव्यः सम्यग्व्यवसितो हि सः ॥',
      iast: 'api cet su-durācāro bhajate mām ananya-bhāk |\nsādhur eva sa mantavyaḥ samyag vyavasito hi saḥ ||',
      en: 'Even one of very wrong conduct who turns to Me with undivided devotion should be regarded as good, for they have resolved rightly.',
      hi: 'यदि कोई अत्यंत दुराचारी भी अनन्य भाव से मेरा भजन करता है, तो उसे साधु ही मानना चाहिए, क्योंकि उसने सही निश्चय कर लिया है।',
    },
    '4.8': {
      dev: 'परित्राणाय साधूनां विनाशाय च दुष्कृताम् ।\nधर्मसंस्थापनार्थाय सम्भवामि युगे युगे ॥',
      iast: 'paritrāṇāya sādhūnāṁ vināśāya ca duṣkṛtām |\ndharma-saṁsthāpanārthāya sambhavāmi yuge yuge ||',
      en: 'To protect the good, to end wrongdoing, and to firmly establish dharma, I come into being age after age.',
      hi: 'सज्जनों की रक्षा के लिए, दुष्कर्मों के विनाश के लिए और धर्म की स्थापना के लिए मैं युग-युग में प्रकट होता हूँ।',
    },
    '2.14': {
      dev: 'मात्रास्पर्शास्तु कौन्तेय शीतोष्णसुखदुःखदाः ।\nआगमापायिनोऽनित्यास्तांस्तितिक्षस्व भारत ॥',
      iast: "mātrā-sparśās tu kaunteya śītoṣṇa-sukha-duḥkha-dāḥ |\nāgamāpāyino 'nityās tāṁs titikṣasva bhārata ||",
      en: 'The touch of the senses with their objects brings cold and heat, pleasure and pain. They come and go and do not last. Bear them patiently, O Bhārata.',
      hi: 'हे कौन्तेय, इंद्रियों और विषयों के संयोग से सर्दी-गर्मी, सुख-दुःख होते हैं; वे आते-जाते हैं और अनित्य हैं। हे भारत, उन्हें धैर्य से सहन करो।',
    },
    '3.35': {
      dev: 'श्रेयान्स्वधर्मो विगुणः परधर्मात्स्वनुष्ठितात् ।\nस्वधर्मे निधनं श्रेयः परधर्मो भयावहः ॥',
      iast: 'śreyān sva-dharmo viguṇaḥ para-dharmāt sv-anuṣṭhitāt |\nsva-dharme nidhanaṁ śreyaḥ para-dharmo bhayāvahaḥ ||',
      en: "Better one's own dharma, though imperfect, than another's dharma done well. Better even to die in one's own dharma; another's path is full of fear.",
      hi: 'अपना धर्म, गुणरहित होने पर भी, अच्छी तरह निभाए गए दूसरे के धर्म से श्रेष्ठ है। अपने धर्म में मरना भी कल्याणकारी है; दूसरे का धर्म भय देने वाला है।',
    },
    '4.7': {
      dev: 'यदा यदा हि धर्मस्य ग्लानिर्भवति भारत ।\nअभ्युत्थानमधर्मस्य तदात्मानं सृजाम्यहम् ॥',
      iast: 'yadā yadā hi dharmasya glānir bhavati bhārata |\nabhyutthānam adharmasya tadātmānaṁ sṛjāmy aham ||',
      en: 'Whenever dharma declines and adharma rises, O Bhārata, then I bring Myself forth.',
      hi: 'हे भारत, जब-जब धर्म की हानि होती है और अधर्म बढ़ता है, तब-तब मैं स्वयं को प्रकट करता हूँ।',
    },
    '4.38': {
      dev: 'न हि ज्ञानेन सदृशं पवित्रमिह विद्यते ।\nतत्स्वयं योगसंसिद्धः कालेनात्मनि विन्दति ॥',
      iast: 'na hi jñānena sadṛśaṁ pavitram iha vidyate |\ntat svayaṁ yoga-saṁsiddhaḥ kālenātmani vindati ||',
      en: 'Nothing in this world purifies like knowledge. One perfected in yoga finds it, in time, within oneself.',
      hi: 'इस संसार में ज्ञान के समान पवित्र करने वाला कुछ भी नहीं है। योग में सिद्ध व्यक्ति समय आने पर उसे अपने भीतर ही पा लेता है।',
    },
    '5.15': {
      dev: 'नादत्ते कस्यचित्पापं न चैव सुकृतं विभुः ।\nअज्ञानेनावृतं ज्ञानं तेन मुह्यन्ति जन्तवः ॥',
      iast: 'nādatte kasyacit pāpaṁ na caiva sukṛtaṁ vibhuḥ |\najñānenāvṛtaṁ jñānaṁ tena muhyanti jantavaḥ ||',
      en: "The all-pervading Lord takes on no one's sin or merit. Knowledge is veiled by ignorance; that is why beings are deluded.",
      hi: 'सर्वव्यापी परमात्मा न किसी का पाप लेता है, न पुण्य। अज्ञान से ज्ञान ढका हुआ है, इसी से जीव मोहित होते हैं।',
    },
    '2.16': {
      dev: 'नासतो विद्यते भावो नाभावो विद्यते सतः ।\nउभयोरपि दृष्टोऽन्तस्त्वनयोस्तत्त्वदर्शिभिः ॥',
      iast: "nāsato vidyate bhāvo nābhāvo vidyate sataḥ |\nubhayor api dṛṣṭo 'ntas tv anayos tattva-darśibhiḥ ||",
      en: 'The unreal has no being; the real never ceases to be. The seers of truth have seen the nature of both.',
      hi: 'असत् का अस्तित्व नहीं है और सत् का अभाव नहीं है। तत्त्वदर्शियों ने इन दोनों का सार देख लिया है।',
    },
    '16.2': {
      dev: 'अहिंसा सत्यमक्रोधस्त्यागः शान्तिरपैशुनम् ।\nदया भूतेष्वलोलुप्त्वं मार्दवं ह्रीरचापलम् ॥',
      iast: 'ahiṁsā satyam akrodhas tyāgaḥ śāntir apaiśunam |\ndayā bhūteṣv aloluptvaṁ mārdavaṁ hrīr acāpalam ||',
      en: 'Non-violence, truth, freedom from anger, renunciation, peace, not slandering, compassion for all beings, freedom from greed, gentleness, modesty and steadiness.',
      hi: 'अहिंसा, सत्य, क्रोध का अभाव, त्याग, शांति, चुगली न करना, प्राणियों पर दया, लोभ का अभाव, कोमलता, लज्जा और चंचलता का अभाव।',
    },
    '18.66': {
      dev: 'सर्वधर्मान्परित्यज्य मामेकं शरणं व्रज ।\nअहं त्वां सर्वपापेभ्यो मोक्षयिष्यामि मा शुचः ॥',
      iast: 'sarva-dharmān parityajya mām ekaṁ śaraṇaṁ vraja |\nahaṁ tvāṁ sarva-pāpebhyo mokṣayiṣyāmi mā śucaḥ ||',
      en: 'Let go of all dharmas and take refuge in Me alone. I will free you from all sins; do not grieve.',
      hi: 'सभी धर्मों को छोड़कर केवल मेरी शरण में आओ। मैं तुम्हें सभी पापों से मुक्त कर दूँगा; शोक मत करो।',
    },
    '3.27': {
      dev: 'प्रकृतेः क्रियमाणानि गुणैः कर्माणि सर्वशः ।\nअहङ्कारविमूढात्मा कर्ताहमिति मन्यते ॥',
      iast: 'prakṛteḥ kriyamāṇāni guṇaiḥ karmāṇi sarvaśaḥ |\nahaṅkāra-vimūḍhātmā kartāham iti manyate ||',
      en: 'All actions are carried out by the guṇas of nature, but one deluded by ego thinks, "I am the doer."',
      hi: 'सभी कर्म प्रकृति के गुणों द्वारा किए जाते हैं, पर अहंकार से मोहित व्यक्ति सोचता है, "मैं कर्ता हूँ।"',
    },
    '8.13': {
      dev: 'ओमित्येकाक्षरं ब्रह्म व्याहरन्मामनुस्मरन् ।\nयः प्रयाति त्यजन्देहं स याति परमां गतिम् ॥',
      iast: 'om ity ekākṣaraṁ brahma vyāharan mām anusmaran |\nyaḥ prayāti tyajan dehaṁ sa yāti paramāṁ gatim ||',
      en: 'Uttering Om, the one-syllabled Brahman, and remembering Me, one who departs leaving the body reaches the supreme goal.',
      hi: 'जो "ॐ" इस एकाक्षर ब्रह्म का उच्चारण करते हुए और मेरा स्मरण करते हुए शरीर त्यागता है, वह परम गति को प्राप्त होता है।',
    },
    '2.50': {
      dev: 'बुद्धियुक्तो जहातीह उभे सुकृतदुष्कृते ।\nतस्माद्योगाय युज्यस्व योगः कर्मसु कौशलम् ॥',
      iast: 'buddhi-yukto jahātīha ubhe sukṛta-duṣkṛte |\ntasmād yogāya yujyasva yogaḥ karmasu kauśalam ||',
      en: 'One joined with wisdom leaves behind both good and bad deeds here and now. So devote yourself to yoga: yoga is skill in action.',
      hi: 'बुद्धि से युक्त व्यक्ति यहीं पुण्य और पाप दोनों को त्याग देता है। इसलिए योग में लग जाओ; कर्मों में कुशलता ही योग है।',
    },
    '6.21': {
      dev: 'सुखमात्यन्तिकं यत्तद्बुद्धिग्राह्यमतीन्द्रियम् ।\nवेत्ति यत्र न चैवायं स्थितश्चलति तत्त्वतः ॥',
      iast: 'sukham ātyantikaṁ yat tad buddhi-grāhyam atīndriyam |\nvetti yatra na caivāyaṁ sthitaś calati tattvataḥ ||',
      en: 'That boundless joy, grasped by the intellect and beyond the senses: knowing it and established in it, one never strays from the truth.',
      hi: 'वह परम सुख जो बुद्धि से ग्रहण होता है और इंद्रियों से परे है, उसे जानकर और उसमें स्थित होकर व्यक्ति सत्य से कभी विचलित नहीं होता।',
    },
    '14.8': {
      dev: 'तमस्त्वज्ञानजं विद्धि मोहनं सर्वदेहिनाम् ।\nप्रमादालस्यनिद्राभिस्तन्निबध्नाति भारत ॥',
      iast: 'tamas tv ajñāna-jaṁ viddhi mohanaṁ sarva-dehinām |\npramādālasya-nidrābhis tan nibadhnāti bhārata ||',
      en: 'Know tamas to be born of ignorance, deluding all embodied beings. It binds through carelessness, laziness and sleep, O Bhārata.',
      hi: 'तमोगुण को अज्ञान से उत्पन्न और सभी देहधारियों को मोहित करने वाला जानो। हे भारत, वह प्रमाद, आलस्य और निद्रा से बाँधता है।',
    },
    '5.21': {
      dev: 'बाह्यस्पर्शेष्वसक्तात्मा विन्दत्यात्मनि यत्सुखम् ।\nस ब्रह्मयोगयुक्तात्मा सुखमक्षयमश्नुते ॥',
      iast: 'bāhya-sparśeṣv asaktātmā vindaty ātmani yat sukham |\nsa brahma-yoga-yuktātmā sukham akṣayam aśnute ||',
      en: 'Unattached to outer contacts, one finds the joy that is within. United with Brahman through yoga, one enjoys a happiness that never fades.',
      hi: 'बाहरी विषयों में आसक्त न होकर व्यक्ति अपने भीतर जो सुख पाता है, ब्रह्म से योगयुक्त होकर वह अक्षय सुख का अनुभव करता है।',
    },
    '2.72': {
      dev: 'एषा ब्राह्मी स्थितिः पार्थ नैनां प्राप्य विमुह्यति ।\nस्थित्वास्यामन्तकालेऽपि ब्रह्मनिर्वाणमृच्छति ॥',
      iast: "eṣā brāhmī sthitiḥ pārtha naināṁ prāpya vimuhyati |\nsthitvāsyām anta-kāle 'pi brahma-nirvāṇam ṛcchati ||",
      en: 'This is the state of Brahman, O Pārtha. Having reached it, one is never deluded again. Abiding in it even at the end of life, one attains the peace of Brahman.',
      hi: 'हे पार्थ, यह ब्राह्मी स्थिति है। इसे पाकर व्यक्ति फिर मोहित नहीं होता। अंतकाल में भी इसमें स्थित होकर वह ब्रह्मनिर्वाण को प्राप्त होता है।',
    },
    '14.5': {
      dev: 'सत्त्वं रजस्तम इति गुणाः प्रकृतिसम्भवाः ।\nनिबध्नन्ति महाबाहो देहे देहिनमव्ययम् ॥',
      iast: 'sattvaṁ rajas tama iti guṇāḥ prakṛti-sambhavāḥ |\nnibadhnanti mahā-bāho dehe dehinam avyayam ||',
      en: 'Sattva, rajas and tamas: these guṇas born of nature bind the imperishable self to the body, O mighty-armed one.',
      hi: 'हे महाबाहो, सत्त्व, रज और तम, प्रकृति से उत्पन्न ये गुण अविनाशी देही को देह में बाँधते हैं।',
    },
  };

  // square -> verse
  const MAP = {
    1: '2.27', 3: '2.62', 4: '16.21', 6: '2.63', 7: '16.4', 9: '3.37', 10: '17.14', 17: '12.13',
    19: '2.47', 20: '17.20', 21: '9.30', 22: '4.8', 26: '2.14', 28: '3.35', 29: '4.7', 37: '4.38',
    44: '5.15', 46: '2.16', 52: '16.2', 54: '18.66', 55: '3.27', 56: '8.13', 60: '2.50', 62: '6.21',
    63: '14.8', 66: '5.21', 68: '2.72', 70: '14.5', 71: '3.37', 72: '14.8',
  };
  // Verses that have a recording in audio/<ref>.mp3 (e.g. audio/2.47.mp3).
  // A verse listed here plays its recording; any other verse falls back to the browser's Hindi voice.
  // Credits are required by the recordings' licences (see audio/CREDITS.md).
  const NEHAL = {
    by: 'NehalDaveND', license: 'CC BY-SA 4.0', licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    source: (v) => `https://commons.wikimedia.org/wiki/File:Gita_c_3_${v}.wav`,
  };
  const AUDIO = {
    '3.27': { ...NEHAL, url: NEHAL.source(27) },
    '3.35': { ...NEHAL, url: NEHAL.source(35) },
    '3.37': { ...NEHAL, url: NEHAL.source(37) },
  };
  const out = {};
  for (const [sq, ref] of Object.entries(MAP)) {
    const a = AUDIO[ref];
    out[sq] = { ref, ...V[ref], audio: a ? `audio/${ref}.mp3` : null, credit: a ? { by: a.by, license: a.license, licenseUrl: a.licenseUrl, url: a.url } : null };
  }
  return out;
})();
