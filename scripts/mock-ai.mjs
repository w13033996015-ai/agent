import http from "node:http";

/**
 * 本地模拟模型服务（仅用于开发 / 演示，不调用真实大模型）。
 *
 * 启动：
 *   node scripts/mock-ai.mjs
 *
 * 然后在「模型设置」中填写：
 *   Base URL: http://127.0.0.1:4010/v1
 *   API Key:  mock-key
 *   模型:     mock-writer
 *
 * 支持 OpenAI 兼容的 /chat/completions，含流式 SSE 与结构化 JSON 任务。
 */

const PORT = Number(process.env.MOCK_AI_PORT || 4010);

const OUTLINE_TITLES = [
  "雪线之下",
  "灯塔守则",
  "第十二声钟",
  "名字的重量",
  "无面人",
  "冰层之下",
  "旧城的火",
  "失忆者来信",
  "黑手套",
  "第一盏灯",
  "长夜将尽",
  "日出之前",
];

const CHARACTERS = [
  {
    name: "谢无咎",
    role: "主角",
    gender: "男",
    age: "二十九",
    personality:
      "寡言、固执，把规矩当作抵御混乱的最后一道墙。越在意的人，越不肯说真话。",
    appearance: "左眼下有旧灯油烫伤，常年穿一件洗得发白的黑色守夜袍。",
    background:
      "十二岁被守夜人从雪地里捡回。养父是落灯之变的幸存者，三年前在一次巡灯后失踪。",
    relationships:
      "与林照是搭档，彼此试探又彼此托底；对议长秦照夜既服从又怀疑。",
    arc: "从守灯的人，变成愿意熄灯的人。",
  },
  {
    name: "林照",
    role: "女主",
    gender: "女",
    age: "二十六",
    personality: "爽利、爱笑，用玩笑藏住恐惧。相信人，却不太相信自己。",
    appearance: "短发，手指常沾灯灰，随身带一枚裂了缝的黄铜怀表。",
    background:
      "灯油商人之女，家族在落灯之变中破产。她靠倒卖旧书进入守夜人档案馆。",
    relationships: "谢无咎的搭档；暗中与白塔的抄经人有来往；母亲在失踪名单上。",
    arc: "从寻找母亲，到接受母亲可能从未爱过她。",
  },
  {
    name: "秦照夜",
    role: "反派",
    gender: "女",
    age: "五十四",
    personality:
      "温和、精确，从不提高声音。真心相信少数人的牺牲可以换来多数人的明天。",
    appearance: "银发一丝不苟，右手戴着一只从不摘下的黑手套。",
    background:
      "现任议长，落灯之变的执行者之一。弟弟死在第七区，她却亲手签署了熄灭令。",
    relationships: "谢无咎的上级；曾与谢的养父共事；对林照怀有隐秘的补偿心理。",
    arc: "从秩序的化身，走向秩序的反噬。",
  },
  {
    name: "阿九",
    role: "重要配角",
    gender: "未知",
    age: "约十六",
    personality: "像野猫一样警觉，说话直白，对灯油的气味异常敏感。",
    appearance: "总戴着一顶过大的兜帽，脚上两只鞋不是一对。",
    background: "第七区的拾荒少年，能听见长明灯里的低语。",
    relationships: "被谢无咎收留；把林照当姐姐；似乎认识白塔里的人。",
    arc: "从只想活下去，到愿意为一个不值得的人点灯。",
  },
];

const ENTRIES = [
  {
    category: "世界观",
    name: "永夜",
    content:
      "一百零三年前，太阳最后一次落下后再未升起。城邦依靠长明灯维持温度与作物，灯油由守夜人从地底深处取回。",
    tags: "核心设定,永夜",
  },
  {
    category: "地点",
    name: "白塔",
    content:
      "城邦最高处的白色石塔，无门无窗，却每晚传出钟声。议会称其为天文台，只有守夜人知道，塔里关着第一盏灯。",
    tags: "地标,伏笔",
  },
  {
    category: "势力",
    name: "守夜人议会",
    content:
      "掌管网道与灯油的十二人议会。表面维持秩序，暗中以「名字」为货币，向地底的某个存在续借光明。",
    tags: "权力,秘密",
  },
  {
    category: "规则",
    name: "灯火交易",
    content:
      "任何人都可以点亮一盏不属于自己的灯，但必须用一段记忆作为灯油。被取走的记忆会出现在别人的梦里。",
    tags: "规则,代价",
  },
  {
    category: "历史",
    name: "落灯之变",
    content:
      "百年前议会下令熄灭第七区所有长明灯，以省下灯油。那一夜冻死三千人，官方史书称之为「必要的修剪」。",
    tags: "历史,创伤",
  },
  {
    category: "物品",
    name: "无名灯",
    content:
      "没有编号、不在任何名册上的灯。灯座刻着守夜人的旧纹，点燃后火焰笔直向上，闻起来像烧焦的糖。",
    tags: "关键物品,伏笔",
  },
];

const WRITING_SAMPLE = `雪在午夜停了。

谢无咎站在第五街的尽头，看着那盏不该存在的灯。灯火很稳，稳得不像在风里，倒像有人用一根看不见的线，把它钉在了夜里。

他伸手去摸灯座，指尖刚碰到铜面，整条街的雪忽然一起亮了。

不是被火照亮的那种亮。光是从雪层下面渗上来的，像有什么东西在地底睁开了眼睛。谢无咎猛地缩手，短棍已经握在掌心。灯下那个戴兜帽的孩子抬起头，冲他露出缺了一颗门牙的笑。

「你听见了吗？」孩子问。

谢无咎没有听见声音。他听见的是另一种东西——寂静。整条街的风、雪、远处的钟声，全在这一瞬间退到了很远的地方。只剩下灯芯燃烧时细微的噼啪声，还有他自己越来越重的心跳。

「钟会多响一声。」孩子把两只不一样的鞋并在一起，像在许愿，「然后，就会有人来收灯油了。」

谢无咎盯着他。 「谁让你在这里点灯？」

孩子歪了歪头，像是在认真思考这个问题。过了很久，他伸出一根冻得发红的手指，指向白塔的方向。

「它让我点的。」

谢无咎顺着他的手指看过去。夜色浓得像化不开的墨，白塔只有一个模糊的轮廓。可就在他看过去的那一瞬间，塔顶亮起了一点光。

很弱，很短，像有人划着了一根火柴。

然后，钟声响了。`;

const CONTINUATION = `
谢无咎是在钟声落尽之后才动的。

他没有去追那个孩子。孩子起身时，雪地上依旧没有影子，脚踝却从兜帽下露出一截青灰色的锁链。谢无咎认得那种锁链——守夜人用来锁灯芯的，三十年前就停产了。

他沿着雪地里的脚印走了七步，脚印便凭空断了。断口很整齐，像有人用刀把这一段路从世界上裁了下来。

回到值班室时，林照正坐在桌边擦她的怀表。她抬眼看了看他的袖口，什么也没问，只把一杯凉透的茶推过来。

「第五街？」她问。

「第五街。」

「几盏？」

谢无咎沉默了一会儿。「十七盏。」他说，「多了一盏。」

林照擦表的手停住了。屋里只剩下炉火的声音。过了很久，她轻声说：「我母亲失踪那天，名册上也多了一盏。」

窗外，白塔的钟又响了一下。`;

const POLISHED = `第七区的雪，一百年来没有化过。

谢无咎沿着结冰的排水沟往前走，风从帽檐下钻进来，贴着后颈，像一只没有体温的手。他数着灯。

第三街十七盏。第四街二十三盏。第五街——

他在街尾停住。

那盏灯立在废弃面包房的门口，灯座是新的，铜面上刻着守夜人的旧纹。可今晚之前，这条街的每一盏灯都该在他的名册里。

他翻开卷了边的册子，借着雪光看了三遍。没有这一盏。

灯下坐着一个孩子，戴着一顶过大的兜帽，两只脚悬在石阶外，鞋不是一对。孩子抬起头，谢无咎发现他身下没有影子。

「守夜人，」孩子说，「你的灯，今晚会多响一声。」`;

function makeOutline(count) {
  const total = Math.min(Math.max(count, 3), 60);
  const volumes = [];
  let made = 0;
  let volumeIndex = 0;
  while (made < total) {
    const size = Math.min(4, total - made);
    volumes.push({
      title: `第${["一", "二", "三", "四", "五", "六", "七", "八", "九", "十"][volumeIndex] || volumeIndex + 1}卷 · ${["永夜", "灰烬", "黎明", "余温", "长夜"][volumeIndex] || "未尽"}`,
      summary:
        volumeIndex === 0
          ? "一盏不在册的灯，让守夜人谢无咎踏进百年前的旧案。他必须在秩序与真相之间，找回被抹去的名字。"
          : "白塔的门被打开后，城邦的光开始加速熄灭。所有被隐瞒的代价，都找上门来。",
      chapters: Array.from({ length: size }, (_, i) => {
        const index = made + i;
        return {
          title: OUTLINE_TITLES[index % OUTLINE_TITLES.length],
          summary: `谢无咎追查第${index + 1}条线索，发现${
            index % 3 === 0
              ? "名册上被涂掉的名字与养父有关"
              : index % 3 === 1
                ? "林照私下与白塔的人接触，并隐瞒了一段记忆"
                : "议会准备再次熄灯，而这一次的名单上有整座第七区"
          }。冲突在${
            index % 2 === 0 ? "钟楼" : "地下灯道"
          }爆发，他被迫做出一个会失去重要之物的选择，结尾留下新的悬念。`,
        };
      }),
    });
    made += size;
    volumeIndex += 1;
  }
  return { volumes };
}

function replyFor(prompt, wantsJson) {
  if (wantsJson) {
    if (prompt.includes('"volumes"')) {
      const match = prompt.match(/共约\s*(\d+)\s*章/);
      return JSON.stringify(makeOutline(match ? Number(match[1]) : 12));
    }
    if (prompt.includes('"characters"')) {
      return JSON.stringify({ characters: CHARACTERS });
    }
    if (prompt.includes('"entries"')) {
      return JSON.stringify({ entries: ENTRIES });
    }
    return JSON.stringify({ result: "ok" });
  }

  if (prompt.includes("请润色下面的章节正文")) return POLISHED;
  if (prompt.includes("自然续写")) return CONTINUATION;
  if (prompt.includes("完整写出")) return WRITING_SAMPLE;

  if (
    prompt.includes("情节摘要") ||
    prompt.includes("前情记忆") ||
    prompt.includes("120–220 字")
  ) {
    return "谢无咎在第五街发现一盏不在册的长明灯，灯下坐着一个没有影子的孩子。孩子告诉他，午夜钟声会多响一次，随后会有人来收灯油。谢无咎在灯火里闻到养父身上烧焦的甜味，决定暂时隐瞒此事，只把多出的灯记在私人册页上。";
  }

  if (prompt.includes("创作讨论")) {
    if (prompt.includes("伏笔")) {
      return "目前可回收的伏笔有三条：1）无影孩子的锁链与守夜人旧式灯芯锁同源，指向议会之外还有人掌握旧技术；2）林照母亲失踪当天，名册同样多出一盏灯，说明「多灯」不是偶发事件；3）秦照夜的黑手套始终未解释，可以是灯油灼伤，也可以是她与「交易」的契约印记。\n\n建议优先回收第二条，用它把林照的私人动机和主线旧案绑在一起，避免她只作为助手存在。";
    }
    if (prompt.includes("反转")) {
      return "三个可选反转：\n\n1. 多出的灯不是别人点的，而是谢无咎养父留下的「延迟交易」——灯亮代表他仍活着，也代表有人在替他偿还记忆。\n\n2. 林照其实记得母亲失踪那晚的事，她的记忆被交易过，而买家正是她信任的抄经人。\n\n3. 议长熄灯不是为了省油，而是为了阻止灯油里的「低语」完成一次集体苏醒。她的恶行有正确动机，但代价依旧不可接受。";
    }
    if (prompt.includes("动机")) {
      return "谢无咎目前的动机是可信的，但还缺少一个「自欺」的层次。他口头上守规矩，实际上是在用规矩逃避一个更痛的问题：养父可能并非受害者，而是当年熄灯令的执行者。\n\n建议在下一章让他主动违背一次守夜人条例，并且用一个很小的理由说服自己——比如为了保护阿九。这样他的坚持和破例会同时变得有代价。";
    }
    return "这一章的节奏前半段偏慢，但慢得有质感：雪、灯、名册的细节在建立世界，不是无效描写。问题在于冲突直到「孩子开口」才真正出现，之前缺少一个让读者不安的异常。\n\n建议把「多出一盏灯」提前到第一段，让谢无咎一开始就处于不确定中；孩子的出现则作为第二层异常。这样结尾「钟会多响一声」的钩子会更有压迫感。\n\n另外，谢无咎闻到养父的味道这个细节很好，建议在后续两章内给它一个可验证的线索，否则容易悬空。";
  }

  return "这是本地模拟模型的示例回复。配置真实模型后，这里会出现与你的作品设定、人物和前情记忆一致的创作内容。";
}

function sendJson(res, content) {
  const payload = {
    id: `mock-${Date.now()}`,
    object: "chat.completion",
    created: Math.floor(Date.now() / 1000),
    model: "mock-writer",
    choices: [
      {
        index: 0,
        message: { role: "assistant", content },
        finish_reason: "stop",
      },
    ],
    usage: {
      prompt_tokens: 100,
      completion_tokens: content.length,
      total_tokens: 100 + content.length,
    },
  };
  res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(payload));
}

async function sendStream(res, content) {
  res.writeHead(200, {
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
  });
  const pieces = content.match(/[\s\S]{1,12}/g) || [];
  for (const piece of pieces) {
    res.write(
      `data: ${JSON.stringify({
        choices: [{ delta: { content: piece }, index: 0 }],
      })}\n\n`
    );
    await new Promise((resolve) => setTimeout(resolve, 12));
  }
  res.write("data: [DONE]\n\n");
  res.end();
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", `http://${req.headers.host}`);

  if (req.method === "GET" && url.pathname.endsWith("/models")) {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(
      JSON.stringify({
        object: "list",
        data: [{ id: "mock-writer", object: "model", owned_by: "noval" }],
      })
    );
    return;
  }

  if (req.method !== "POST" || !url.pathname.endsWith("/chat/completions")) {
    res.writeHead(404, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: { message: "Not found" } }));
    return;
  }

  let body = "";
  for await (const chunk of req) body += chunk;

  let data;
  try {
    data = JSON.parse(body || "{}");
  } catch {
    res.writeHead(400, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: { message: "Invalid JSON" } }));
    return;
  }

  const messages = Array.isArray(data.messages) ? data.messages : [];
  const system = messages.find((m) => m.role === "system")?.content || "";
  const user = [...messages].reverse().find((m) => m.role === "user")?.content || "";
  const prompt = `${system}\n${user}`;
  const wantsJson = prompt.includes("只输出如下 JSON 结构");
  const content = replyFor(prompt, wantsJson);

  console.log(
    `[mock-ai] stream=${Boolean(data.stream)} json=${wantsJson} model=${data.model || "-"} prompt=${prompt.length} chars ua=${req.headers["user-agent"] || "-"} session=${req.headers["x-opencode-session"] || "-"}`
  );

  if (data.stream && !wantsJson) {
    await sendStream(res, content);
  } else {
    sendJson(res, content);
  }
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`[mock-ai] listening on http://127.0.0.1:${PORT}/v1`);
  console.log("[mock-ai] Base URL: http://127.0.0.1:4010/v1 · Key: mock-key · Model: mock-writer");
});
