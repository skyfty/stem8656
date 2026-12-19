export type QuestionType =
  | 'FILL'
  | 'JUDGE'
  | 'MULTIPLE'
  | 'PROGRAMMING'
  | 'SINGLE';

export type Difficulty = 'EASY' | 'HARD' | 'MEDIUM';

export interface EditorialQuestion {
  answer: boolean | string | string[] | null;
  content: string;
  difficulty: Difficulty;
  editorKind: string;
  estimatedMinutes: number;
  explanation: string;
  key: string;
  knowledgePoint: string;
  options: string[];
  points: number;
  title: string;
  type: QuestionType;
}

interface SubjectTerm {
  definition: string;
  term: string;
}

interface AppliedTask {
  explanation: string;
  prompt: string;
  title: string;
}

interface TopicDefinition {
  applied: AppliedTask[];
  editorKind?: string;
  groups: string[];
  judgments: Array<[number, number]>;
  key: string;
  subjectCode: string;
  terms: SubjectTerm[];
}

const GROUPS = [
  '下列理解中，哪些表述与所属概念正确对应？',
  '检查一组学习笔记，选择所有概念与解释匹配的表述。',
  '围绕本专题的核心知识，哪些选项给出了准确说明？',
  '从概念辨析的角度，选出所有成立的说法。',
  '在复习与交流时，哪些表达能够准确传达本专题知识？',
];

function definitions(spec: TopicDefinition) {
  return spec.terms.map(({ term, definition }) => ({ definition, term }));
}

function makeConceptQuestions(spec: TopicDefinition): EditorialQuestion[] {
  const result: EditorialQuestion[] = [];
  const topic = spec.key;

  spec.terms.slice(0, 10).forEach((entry, index) => {
    const others = spec.terms
      .filter((candidate) => candidate.term !== entry.term)
      .slice(index % 3, (index % 3) + 3);
    const correct = `“${entry.term}”指的是：${entry.definition}`;
    const distractors = others.map(
      (other) => `“${entry.term}”指的是：${other.definition}`,
    );
    result.push(
      choiceQuestion({
        answer: correct,
        content: `在${
          {
            ai: '人工智能',
            algorithms: '算法',
            cpp: 'C++',
            python: 'Python',
            scratch: '图形化编程',
          }[spec.subjectCode] ?? spec.subjectCode
        }专题中学习“${entry.term}”时，下面哪一项准确说明了它的含义？`,
        difficulty: index < 6 ? 'EASY' : 'MEDIUM',
        distractors,
        estimatedMinutes: 1,
        explanation: correct,
        key: `${topic}-concept-forward-${index + 1}`,
        knowledgePoint: spec.terms[index]!.term,
        title: `理解${entry.term}`,
      }),
    );
  });

  spec.terms.slice(0, 10).forEach((entry, index) => {
    const alternative = spec.terms[(index + 4) % spec.terms.length]!;
    const promptDefinition = alternative.definition;
    const correct = alternative.term;
    const distractors = spec.terms
      .filter((candidate) => candidate.term !== correct)
      .slice(index % 4, (index % 4) + 3)
      .map((candidate) => candidate.term);
    result.push(
      choiceQuestion({
        answer: correct,
        content: `有同学这样记录：“${promptDefinition}”这描述的是哪一个概念？`,
        difficulty: index < 5 ? 'EASY' : 'MEDIUM',
        distractors,
        estimatedMinutes: 1,
        explanation: `“${correct}”的含义是：${promptDefinition}`,
        key: `${topic}-concept-reverse-${index + 1}`,
        knowledgePoint: spec.terms[(index + 4) % spec.terms.length]!.term,
        title: `辨认${correct}`,
      }),
    );
  });

  for (let index = 0; index < 5; index += 1) {
    const correctIndexes = [index, (index + 3) % 10, (index + 6) % 10];
    const wrongDefinitionIndexes = [(index + 1) % 10, (index + 8) % 10];
    const correct = correctIndexes.map(
      (item) => `“${spec.terms[item]!.term}”是${spec.terms[item]!.definition}`,
    );
    const wrong = wrongDefinitionIndexes.map(
      (item, offset) =>
        `“${spec.terms[item]!.term}”是${
          spec.terms[(item + offset + 2) % 10]!.definition
        }`,
    );
    result.push(
      multipleQuestion({
        answer: correct,
        content: GROUPS[index]!,
        difficulty: 'MEDIUM',
        distractors: wrong,
        estimatedMinutes: 2,
        explanation: `应选择${correctIndexes
          .map((item) => `“${spec.terms[item]!.term}”`)
          .join('、')}。其余选项把概念与另一条解释错误搭配。`,
        key: `${topic}-concept-multiple-${index + 1}`,
        knowledgePoint: spec.terms[correctIndexes[0]!]!.term,
        title: `辨析${spec.terms[correctIndexes[0]!]!.term}`,
      }),
    );
  }

  spec.judgments.forEach(([termIndex, definitionIndex], index) => {
    const term = spec.terms[termIndex]!;
    const definition = spec.terms[definitionIndex]!;
    const expected = termIndex === definitionIndex;
    result.push({
      answer: expected,
      content: `判断：在“${spec.terms[0]!.term}”等概念的学习中，“${
        term.term
      }”的含义是“${definition.definition}”。`,
      difficulty: 'EASY',
      editorKind: '',
      estimatedMinutes: 1,
      explanation: expected
        ? `判断正确。“${term.term}”的含义确实是“${term.definition}”。`
        : `判断错误。“${term.term}”的含义是“${
            term.definition
          }”，题中给出的是“${definition.term}”的解释。`,
      key: `${topic}-concept-judge-${index + 1}`,
      knowledgePoint: term.term,
      options: ['正确', '错误'],
      points: 4,
      title: `核对${term.term}`,
      type: 'JUDGE',
    });
  });

  spec.terms.slice(0, 5).forEach((entry, index) => {
    result.push({
      answer: entry.term,
      content: `根据解释填写对应概念：${entry.definition}`,
      difficulty: index < 3 ? 'EASY' : 'MEDIUM',
      editorKind: '',
      estimatedMinutes: 1,
      explanation: `该解释对应“${entry.term}”。填写时注意使用准确的术语。`,
      key: `${topic}-concept-fill-${index + 1}`,
      knowledgePoint: entry.term,
      options: [],
      points: 4,
      title: `填写${entry.term}`,
      type: 'FILL',
    });
  });

  return result;
}

function choiceQuestion(input: {
  answer: string;
  content: string;
  difficulty: Difficulty;
  distractors: string[];
  estimatedMinutes: number;
  explanation: string;
  key: string;
  knowledgePoint: string;
  title: string;
}): EditorialQuestion {
  const ordered = [...input.distractors, input.answer];
  const shift = hash(input.key) % ordered.length;
  const options = [...ordered.slice(shift), ...ordered.slice(0, shift)];
  const answer = String.fromCharCode(65 + options.indexOf(input.answer));
  return {
    answer,
    content: input.content,
    difficulty: input.difficulty,
    editorKind: '',
    estimatedMinutes: input.estimatedMinutes,
    explanation: input.explanation,
    key: input.key,
    knowledgePoint: input.knowledgePoint,
    options,
    points:
      input.difficulty === 'HARD' ? 12 : input.difficulty === 'MEDIUM' ? 8 : 5,
    title: input.title,
    type: 'SINGLE',
  };
}

function multipleQuestion(input: {
  answer: string[];
  content: string;
  difficulty: Difficulty;
  distractors: string[];
  estimatedMinutes: number;
  explanation: string;
  key: string;
  knowledgePoint: string;
  title: string;
}): EditorialQuestion {
  const combined = [
    ...input.answer.map((text) => ({ correct: true, text })),
    ...input.distractors.map((text) => ({ correct: false, text })),
  ];
  const shift = hash(input.key) % combined.length;
  const options = [...combined.slice(shift), ...combined.slice(0, shift)];
  const answer = options
    .map((item, index) => (item.correct ? String.fromCharCode(65 + index) : ''))
    .filter(Boolean);
  return {
    answer,
    content: input.content,
    difficulty: input.difficulty,
    editorKind: '',
    estimatedMinutes: input.estimatedMinutes,
    explanation: input.explanation,
    key: input.key,
    knowledgePoint: input.knowledgePoint,
    options: options.map((item) => item.text),
    points: 10,
    title: input.title,
    type: 'MULTIPLE',
  };
}

function hash(value: string) {
  let result = 0;
  for (const character of value) {
    result = (result * 31 + character.codePointAt(0)!) % 2_147_483_647;
  }
  return result;
}

function makeAppliedQuestions(spec: TopicDefinition): EditorialQuestion[] {
  if (spec.applied.length !== 15) {
    throw new Error(`${spec.key} must define exactly 15 applied tasks`);
  }
  if (!spec.editorKind) {
    return spec.applied.map((task, index) =>
      choiceQuestion({
        answer: task.explanation,
        content: task.prompt,
        difficulty: index < 5 ? 'EASY' : index < 10 ? 'MEDIUM' : 'HARD',
        distractors: [
          spec.applied[(index + 1) % 15]!.explanation,
          spec.applied[(index + 5) % 15]!.explanation,
          spec.applied[(index + 9) % 15]!.explanation,
        ],
        estimatedMinutes: index < 10 ? 2 : 3,
        explanation: task.explanation,
        key: `${spec.key}-applied-${index + 1}`,
        knowledgePoint: spec.terms[index % spec.terms.length]!.term,
        title: task.title,
      }),
    );
  }
  return spec.applied.map((task, index) => ({
    answer: null,
    content: task.prompt,
    difficulty: index < 5 ? 'EASY' : index < 10 ? 'MEDIUM' : 'HARD',
    editorKind: spec.editorKind!,
    estimatedMinutes: index < 10 ? 10 : 15,
    explanation: task.explanation,
    key: `${spec.key}-applied-${index + 1}`,
    knowledgePoint: spec.terms[index % spec.terms.length]!.term,
    options: [],
    points: index < 5 ? 10 : index < 10 ? 15 : 20,
    title: task.title,
    type: 'PROGRAMMING',
  }));
}

export function buildTopicQuestions(
  spec: TopicDefinition,
): EditorialQuestion[] {
  if (spec.terms.length !== 10 || spec.judgments.length !== 5) {
    throw new Error(`${spec.key} needs ten concepts and five judgments`);
  }
  const questions = [
    ...makeConceptQuestions(spec),
    ...makeAppliedQuestions(spec),
  ];
  if (questions.length !== 50) {
    throw new Error(`${spec.key} generated ${questions.length} questions`);
  }
  const uniqueText = new Set(
    questions.map((question) => `${question.title}\n${question.content}`),
  );
  if (uniqueText.size !== questions.length) {
    throw new Error(`${spec.key} contains duplicate question text`);
  }
  return questions;
}

export function readTopicDefinition(value: {
  editorKind?: string;
  key: string;
  subjectCode: string;
}): TopicDefinition {
  const spec = TOPICS.find((candidate) => candidate.key === value.key);
  if (!spec) throw new Error(`Missing question definition: ${value.key}`);
  return spec;
}

const TOPICS: TopicDefinition[] = [
  {
    key: 'scratch-motion',
    subjectCode: 'scratch',
    editorKind: 'scratch',
    terms: [
      { term: '舞台', definition: '角色演出、运动和显示结果的矩形区域' },
      { term: 'x 坐标', definition: '表示角色在舞台上左右位置的数值' },
      { term: 'y 坐标', definition: '表示角色在舞台上上下位置的数值' },
      { term: '面向方向', definition: '决定当前指令执行后角色朝向的角度' },
      { term: '造型', definition: '同一角色可以切换的外观图像' },
      { term: '顺序执行', definition: '积木按照从上到下连接后的先后次序运行' },
      {
        term: '事件积木',
        definition: '指定一段程序在何种操作或信号出现时开始的积木',
      },
      { term: '绿旗', definition: '启动项目的运行控件，可触发对应事件程序' },
      {
        term: '坐标复位',
        definition: '在开始新动作前把位置和方向设置回确定状态',
      },
      {
        term: '运行结果',
        definition: '程序执行后在舞台和角色状态上表现出的变化',
      },
    ],
    judgments: [
      [0, 0],
      [1, 1],
      [2, 3],
      [4, 5],
      [9, 9],
    ],
    groups: GROUPS,
    applied: [
      {
        title: '回到舞台中央',
        prompt:
          '用 Scratch 制作“绿旗点击后回到舞台中央”，并说明使用了哪些积木。',
        explanation:
          '使用绿旗事件启动，在坐标归位积木中把 x、y 设为 0，并通过运行确认角色中心回到舞台原点。',
      },
      {
        title: '向右再向上',
        prompt: '让角色先从起点向右移动 80，再向上移动 60，输出一条连续路径。',
        explanation:
          '两次移动分别改变 x 和 y；可以先水平移动再垂直移动，方向或坐标要与期望路线一致。',
      },
      {
        title: '沿正方形边界',
        prompt: '让角色沿边长 120 的正方形边界走一圈并回到起点。',
        explanation:
          '重复四次“移动 120、向右转 90 度”，最后位置和方向应恢复，便于检验闭合路径。',
      },
      {
        title: '面向点击位置',
        prompt: '角色先转向鼠标指针方向，再前进 50，制作追随指针的动作。',
        explanation:
          '先读取指针位置并更新角色面向方向，再执行移动；连续运行时需要持续更新方向。',
      },
      {
        title: '双造型行走',
        prompt: '角色前进时交替切换两个造型，停止后保持当前造型。',
        explanation:
          '把移动与造型切换放进有限循环，每轮改变一次造型，循环结束后不再切换。',
      },
      {
        title: '对称的舞台边框',
        prompt:
          '角色从原点出发，按上、右、下、左各 100 的路线运动，检查旋转与移动的对应关系。',
        explanation:
          '将方向变化和坐标变化对应起来；每一步都记录坐标，可发现方向多转或少转。',
      },
      {
        title: '按键控制四向',
        prompt: '使用四个方向键控制角色上下左右移动，并限制角色不能走出舞台。',
        explanation:
          '不同按键对应不同坐标变化；移动后检查边界并阻止越界。可用条件判断包围每次移动。',
      },
      {
        title: '不同速度的动画',
        prompt: '比较一次移动 10 和每次移动 1、重复 10 次的视觉差别。',
        explanation:
          '总位移相同不代表过程相同；分多次小步移动通常能看到更连续的中间位置，也能在中间检查条件。',
      },
      {
        title: '路径记录器',
        prompt: '让角色依次经过四个指定坐标，并把每一步坐标显示在变量中。',
        explanation:
          '按顺序移动到目标，每到一个点更新两个变量；最后一次应显示终点坐标。',
      },
      {
        title: '可暂停的巡逻',
        prompt: '角色在左右两个坐标间往返，按空格时停在当前位置。',
        explanation:
          '巡逻由移动和方向切换组成；按键事件只改变暂停状态，恢复后继续，不重新创建角色。',
      },
      {
        title: '方向与坐标配合',
        prompt:
          '解释为什么改变面向 90 度后执行移动可能改变 y 而不是 x，并用作品验证。',
        explanation:
          '移动改变哪个坐标取决于运动方式与方向的约定；应查看实际积木语义，用起点、方向、终点三组证据验证。',
      },
      {
        title: '多角色队形',
        prompt: '让三个角色分别位于舞台左、中、右并面向中央。',
        explanation:
          '给每个角色设置不同坐标与方向，分别测试位置；角色独立状态互相不应覆盖。',
      },
      {
        title: '往返计时',
        prompt: '角色从原点到达右边界再返回，比较移动次数与总距离。',
        explanation:
          '总路程是去程与回程之和，每一步距离乘以有效移动次数；不能在返回时遗漏方向变化。',
      },
      {
        title: '坐标边界检测',
        prompt: '角色移动后报告自己是否已经接近四个边界。',
        explanation:
          '将当前坐标与舞台边界范围比较，分别判断左右和上下；报告时保留实际坐标作为证据。',
      },
      {
        title: '动画节奏设计',
        prompt: '设计角色出场动画，综合使用造型、移动、等待和复位。',
        explanation:
          '先复位保证每次结果一致，再按顺序切换造型、移动和等待；最后从多次运行检查节奏是否稳定。',
      },
    ],
  },
  {
    key: 'scratch-control',
    subjectCode: 'scratch',
    editorKind: 'scratch',
    terms: [
      { term: '条件判断', definition: '根据侦测到的状态决定是否执行一组积木' },
      {
        term: '双分支',
        definition: '条件成立执行一组动作，否则执行另一组动作的结构',
      },
      {
        term: '广播消息',
        definition: '由一个角色发出、可让其他角色接收的命名信号',
      },
      {
        term: '接收消息',
        definition: '以指定消息名称作为某个脚本开始触发的帽子积木',
      },
      {
        term: '初始化脚本',
        definition: '在项目开始时设置变量、位置、外观等确定状态的一组积木',
      },
      {
        term: '重复触发',
        definition: '同一事件信号让同一段动作在短时间内多次开始的现象',
      },
      {
        term: '有限循环',
        definition: '按照给定次数重复执行积木，次数结束后继续向下运行',
      },
      {
        term: '无限循环',
        definition: '持续重复检查条件或执行动作，直到外部停止项目',
      },
      {
        term: '侦测报告值',
        definition: '读取按键、碰撞或其他状态后供条件判断使用的数据',
      },
      {
        term: '事件顺序',
        definition: '不同消息和动作之间按设计发生的先后关系',
      },
    ],
    judgments: [
      [0, 0],
      [2, 2],
      [3, 4],
      [6, 7],
      [9, 9],
    ],
    groups: GROUPS,
    applied: [
      {
        title: '按键切换角色',
        prompt: '按空格让角色在两种造型间切换，按绿旗恢复初始状态。',
        explanation:
          '用按键事件触发造型变化，绿旗事件设置初始造型，两类脚本不能互相覆盖启动条件。',
      },
      {
        title: '碰边反弹',
        prompt: '角色碰到舞台边缘时改变方向并继续移动。',
        explanation:
          '持续移动中不断侦测碰撞，条件成立时调整方向；只应改一次，避免在同一位置反复反转。',
      },
      {
        title: '按键控制开关',
        prompt: '按一次空格打开角色显示，再按一次隐藏。',
        explanation:
          '用一个布尔状态记录当前显示情况，按键事件先翻转状态，再根据状态执行显示或隐藏。',
      },
      {
        title: '主持人广播开场',
        prompt: '主持人发出“开始表演”后，歌手和舞者同时开始各自的脚本。',
        explanation:
          '各角色用同名接收消息启动自己的动作，初始化完成后主持人只广播一次。',
      },
      {
        title: '停止所有动作',
        prompt: '点击停止按钮后，让所有角色停止巡逻并回到起始位置。',
        explanation:
          '发出统一定位消息，各角色接收后停止自身循环并复位；需要保证停止不重新触发巡逻。',
      },
      {
        title: '分支故事入口',
        prompt: '提问后按 A 进入森林，按 B 进入海边，其他按键不作选择。',
        explanation:
          '分别侦测按键，按不同消息进入对应场景；未选择时保持当前场景并显示操作提示。',
      },
      {
        title: '防止重复广播',
        prompt: '角色碰到目标时原本会连续加分，修改为每次碰撞只记录一次。',
        explanation:
          '加分后立即离开状态或记录已经触发，使同一次碰撞不满足再次加分条件。',
      },
      {
        title: '倒计时提醒',
        prompt: '变量从 10 开始每次减 1，到 0 时广播结束消息并停止数字变化。',
        explanation:
          '有限循环或条件循环中判断是否到达 0，减到 0 后发送一次消息，后续不再进入扣减。',
      },
      {
        title: '消息名称管理',
        prompt: '重构三个角色之间名称混乱的广播，使职责清楚且不丢消息。',
        explanation:
          '按动作命名消息并在发送者、接收者中统一；发送前完成数据准备，接收者只处理与自身有关的消息。',
      },
      {
        title: '循环中的等待',
        prompt: '让角色持续巡逻，但每走一步停半秒，并随时响应暂停键。',
        explanation:
          '把等待放入每轮动作，暂停判断也应能及时执行；过长的等待会延迟交互响应。',
      },
      {
        title: '条件顺序排查',
        prompt:
          '编写分数大于 90 显示优秀、大于 60 显示通过的判断，并检查边界。',
        explanation:
          '先判断更严格的分数段，后续判断才不会被前一段覆盖；分别测试 60、61、90、91。',
      },
      {
        title: '多个角色统一复位',
        prompt: '绿旗点击后让三个角色回到各自起点，且不出现短暂旧动作。',
        explanation:
          '每个角色在绿旗脚本中先停止自身巡逻并复位，再等待开始信号，避免旧循环继续移动。',
      },
      {
        title: '键盘连按处理',
        prompt: '按住右键时角色持续右移，松开后停止，速度保持稳定。',
        explanation:
          '循环中侦测按键状态并执行小步移动，松开后不再移动；按键状态侦测比反复启动事件可靠。',
      },
      {
        title: '多重条件选择',
        prompt: '根据温度显示寒冷、舒适或炎热，并覆盖三个等级。',
        explanation:
          '用两个阈值划分三个互斥区间，测试阈值两侧和中间值，确保没有范围遗漏。',
      },
      {
        title: '游戏开始流程',
        prompt: '设计从欢迎页点击开始、进入倒计时、再开始计分的完整事件链。',
        explanation:
          '各阶段由不同消息推进，初始化只执行一次；倒计时结束才允许计分，避免欢迎页提前触发。',
      },
    ],
  },
  {
    key: 'scratch-creative',
    subjectCode: 'scratch',
    editorKind: 'scratch',
    terms: [
      {
        term: '全局变量',
        definition: '所有角色和舞台都能读取，并按作用方案更新的一份数据',
      },
      { term: '局部变量', definition: '仅供创建它的当前角色使用的变量' },
      {
        term: '克隆体',
        definition: '运行时由本体创建、可执行自身脚本的角色副本',
      },
      { term: '本体', definition: '创建克隆体并保留原始脚本的角色' },
      {
        term: '克隆体生命周期',
        definition: '从创建、运行行为到删除并停止占用资源的完整过程',
      },
      {
        term: '随机数',
        definition: '每次执行在规定范围内产生不确定整数或小数的值',
      },
      { term: '碰撞检测', definition: '判断两个角色的图形区域是否接触的操作' },
      {
        term: '游戏状态',
        definition: '表示当前处于准备、进行、暂停或结束等阶段的数据与表现',
      },
      {
        term: '难度曲线',
        definition: '随进度变化的出现频率、速度或数量所形成的挑战变化',
      },
      {
        term: '试玩记录',
        definition: '记录操作、发生结果和重复条件，用来改进规则的信息',
      },
    ],
    judgments: [
      [1, 1],
      [2, 3],
      [4, 4],
      [5, 6],
      [9, 9],
    ],
    groups: GROUPS,
    applied: [
      {
        title: '收集物不断出现',
        prompt: '制作每隔一秒在随机位置创建一个收集物克隆体的玩法。',
        explanation:
          '本体按间隔创建克隆体并限定位置范围，克隆体负责移动和显示，生命周期结束后删除自身。',
      },
      {
        title: '克隆体被收集后消失',
        prompt: '角色碰到收集物时增加分数，被碰到的克隆体只消失一次。',
        explanation:
          '碰撞与计分由对应克隆体处理，计分后立即删除自身，避免下一轮重复加分。',
      },
      {
        title: '生命值用完结束',
        prompt: '每次失误扣一条生命，生命为 0 时停止生成并显示结束画面。',
        explanation:
          '统一的全局变量保存生命，扣减后检查是否归零，再切换游戏状态以阻止继续生成或计分。',
      },
      {
        title: '三档速度递增',
        prompt: '根据分数进入慢、中、快三个阶段，阶段只切换一次。',
        explanation:
          '用分数区间或阶段变量决定速度，每次切换后更新阶段，避免每帧重复启动新脚本。',
      },
      {
        title: '暂停并恢复',
        prompt: '按 P 暂停倒计时和角色运动，再按一次从原状态继续。',
        explanation:
          '游戏状态控制其他循环是否执行，暂停不重置分数；恢复时原数据保留。',
      },
      {
        title: '倒计时游戏',
        prompt: '开始后倒计时 30 秒，归零时停止玩法并显示最终分数。',
        explanation:
          '计时循环检查结束条件，归零后发出结束信号并停止生成；分数在玩法结束时保留。',
      },
      {
        title: '多目标计分',
        prompt: '不同收集物有不同分值，确保每个克隆体按自身类型计分。',
        explanation:
          '可为克隆体设置局部属性或创建时赋予分值，碰撞时读取该属性，不能都被最后创建的类型覆盖。',
      },
      {
        title: '失败后复位重玩',
        prompt: '游戏结束后按 R 重新开始，清空分数、生命和所有克隆体。',
        explanation:
          '重新开始时停止旧脚本、删除残留克隆体，再初始化变量和角色，最后进入进行状态。',
      },
      {
        title: '随机落点范围',
        prompt: '收集物只在舞台上方出现，并确保能够移动到玩家附近。',
        explanation:
          '随机 x 使用舞台宽度范围，初始 y 固定在有效区域；应测试两端值，避免落点始终无法到达。',
      },
      {
        title: '公平的随机序列',
        prompt: '试玩发现连续出现三个无法收集的对象，调整随机生成策略。',
        explanation:
          '先记录生成结果确认问题，再限制连续困难类型或根据上一结果调整范围；用多轮试玩比较效果。',
      },
      {
        title: '即时得分反馈',
        prompt: '收集成功时数字立刻变化并播放一种音效，但不能延迟下一次操作。',
        explanation:
          '计分更新与轻量反馈同时完成，反馈不阻塞主循环；状态文字应读取真实变量而非另存一份。',
      },
      {
        title: '游戏规则卡',
        prompt: '为接星星玩法写出开始、操作、成功、失败与重玩规则。',
        explanation:
          '规则需完整覆盖玩家操作和状态转换，尤其是何时开始计分、何时结束以及重玩时清空哪些数据。',
      },
      {
        title: '只改一个因素做试玩',
        prompt: '比较对象速度提高前后游戏难度的变化，设计一次公平试玩。',
        explanation:
          '只改变速度一个因素，其他规则与时长保持一致，记录成功次数和失误原因后再比较。',
      },
      {
        title: '对象数量性能',
        prompt: '游戏运行越久越慢，排查克隆体是否持续累积。',
        explanation:
          '检查每个创建路径是否都有删除条件，统计存活克隆体数量；增加对象前先修复旧对象生命周期。',
      },
      {
        title: '完整游戏发布',
        prompt: '把规则、核心玩法、三阶段难度和复盘说明整理成可试玩作品。',
        explanation:
          '发布前覆盖开始到重玩流程，检查每个阶段状态互斥、克隆体可清理，并用真实试玩记录说明一次修改。',
      },
    ],
  },
  {
    key: 'python-basics',
    subjectCode: 'python',
    editorKind: 'python',
    terms: [
      {
        term: '变量',
        definition: '把名字绑定到一个值，之后可通过名字读取该值',
      },
      { term: '整数', definition: '表示没有小数部分的数，例如 7 或 -3' },
      {
        term: '浮点数',
        definition: '用浮点表示法保存、可以包含小数部分的数值类型',
      },
      { term: '字符串', definition: '用引号包围并按照字符顺序保存的文本数据' },
      {
        term: 'input 函数',
        definition: '从标准输入读取一行文本，并把该行作为字符串返回',
      },
      {
        term: 'print 函数',
        definition: '把一个或多个对象的文本表示输出到标准输出',
      },
      {
        term: '类型转换',
        definition: '使用 int、float 或 str 等函数把一个值转换为另一种类型',
      },
      {
        term: '语法错误',
        definition: '代码不符合 Python 语法规则，执行前就无法完成解析的问题',
      },
      {
        term: '运行时错误',
        definition: '语法通过后，在执行某个操作时发生的错误',
      },
      {
        term: '表达式',
        definition: '由值、变量和运算符等组成并可计算出一个结果的代码片段',
      },
    ],
    judgments: [
      [0, 0],
      [2, 3],
      [4, 4],
      [7, 8],
      [9, 9],
    ],
    groups: GROUPS,
    applied: [
      {
        title: '个性问候卡',
        prompt: '读取姓名和喜欢的学科，输出一句完整的个性化问候。',
        explanation:
          '两次 input 都得到字符串，按顺序存入变量，再用 f-string 插入输出；先确认变量含义和标点。',
      },
      {
        title: '年龄差计算器',
        prompt: '输入两个人的年龄，输出两人的年龄差。',
        explanation:
          'input 后转换为 int，计算结果可为正数；题目若要求绝对差还需处理顺序。',
      },
      {
        title: '阅读时间换算',
        prompt: '输入分钟数，输出小时和剩余分钟数。',
        explanation:
          '用整除 60 得到小时，用取余 60 得到剩余分钟；两个结果应来自同一个输入。',
      },
      {
        title: '购物找零',
        prompt: '输入付款金额和商品总价，输出应找回的金额并保留两位小数。',
        explanation:
          '金额转 float 后相减，用格式化保留两位小数；额外检查付款是否足够。',
      },
      {
        title: '一周学习时长',
        prompt: '输入七天每天的学习分钟数，输出总分钟数和平均分钟数。',
        explanation:
          '七次输入转数值后累加，平均用总和除以 7；输出平均值时说明取整或保留小数规则。',
      },
      {
        title: '字符拼接与数值相加',
        prompt: '对比 "3" + "4" 与 3 + 4 的结果并解释类型。',
        explanation:
          '第一个表达式两边是字符串，执行拼接得到 34；第二个表达式是整数相加，得到 7。',
      },
      {
        title: '温度转换器',
        prompt: '输入摄氏温度，按公式转换为华氏温度并输出。',
        explanation:
          '先转换输入为 float，再按先乘后加的顺序计算，用括号明确公式并保留适当小数。',
      },
      {
        title: '秒数拆分',
        prompt: '输入总秒数，输出小时、分钟和秒。',
        explanation:
          '先除 3600 取整得小时，对剩余秒数除 60；每一步都更新后续使用的余数。',
      },
      {
        title: '错误信息诊断',
        prompt: '读取一段缺少右括号或把整数和文本相加的报错，说明先检查什么。',
        explanation:
          '缺少括号通常是语法错误，先按报错位置检查符号配对；类型相加错误发生在运行阶段，应检查变量实际类型。',
      },
      {
        title: '变量命名审查',
        prompt:
          '把 a、b、x1 等含义不明的名字改为适合记录商品单价、数量和总价的名字。',
        explanation:
          '名字应表达保存的对象且风格一致，单位可在说明中补充；避免用无意义单字母掩盖含义。',
      },
      {
        title: '输入校验提示',
        prompt: '为年龄输入增加提示，当输入不是整数时说明原因而不立即退出。',
        explanation:
          '先尝试转换为 int，成功后再范围检查；转换失败时输出明确提示，循环直到获得有效输入。',
      },
      {
        title: '收支余额',
        prompt: '输入初始余额、收入与支出，输出最终余额。',
        explanation:
          '三个值都为金额时应转数值，按余额加收入再减支出；负数结果要如实输出或按业务提示。',
      },
      {
        title: '多行清单',
        prompt: '输入三项学习任务，按编号逐行输出。',
        explanation:
          '分别读取三个字符串可保持原顺序；输出时加入序号和空格，不把编号误当作字符串内容。',
      },
      {
        title: '整数与浮点结果',
        prompt: '比较 9 / 3、9 // 2 和 9 % 2 的结果与含义。',
        explanation:
          '/ 进行普通除法得到浮点数，// 向下取整商，% 取余；三者不能因数值偶尔相等而混用。',
      },
      {
        title: '完成命令行小工具',
        prompt:
          '制作一个能读入、计算并格式化显示预算余额的程序，附三组输入输出记录。',
        explanation:
          '将读取、转换、计算与输出排成清晰顺序；三组数据至少包括整数结果、小数结果和余额不足。',
      },
    ],
  },
  {
    key: 'python-flow',
    subjectCode: 'python',
    editorKind: 'python',
    terms: [
      {
        term: '布尔值',
        definition: '只有 True 和 False 两种取值，用来表示判断结果的数据',
      },
      {
        term: 'if 语句',
        definition: '根据紧邻条件的真假决定是否执行一段缩进代码的结构',
      },
      {
        term: 'elif 分支',
        definition: '前面的条件都不成立时，再检查一个新条件的互斥分支',
      },
      {
        term: 'for 循环',
        definition: '依次从可迭代对象取出项目，并对每个项目执行循环体',
      },
      {
        term: 'while 循环',
        definition: '只要条件保持为真就继续执行循环体，通常需要主动改变条件',
      },
      {
        term: '累加器',
        definition: '在循环前设初值，并在每轮把新值合并到其中的变量',
      },
      {
        term: '追踪表',
        definition: '逐轮记录变量和判断结果，用来观察程序状态的表格',
      },
      {
        term: '无限循环',
        definition: '循环的结束条件始终不能成立，导致循环体反复执行',
      },
      {
        term: '边界样例',
        definition: '取自取值边缘、最容易暴露遗漏条件的数据',
      },
      {
        term: '嵌套循环',
        definition: '一个循环的循环体中又包含另一个完整循环的结构',
      },
    ],
    judgments: [
      [0, 0],
      [2, 3],
      [4, 5],
      [6, 7],
      [9, 9],
    ],
    groups: GROUPS,
    applied: [
      {
        title: '成绩等级判断',
        prompt: '输入 0 到 100 的整数成绩，输出优秀、合格或待提高三个等级。',
        explanation:
          '用严格递减阈值划分互斥区间，先排除范围外输入；测试 0、60、85、100 及阈值上下。',
      },
      {
        title: '两个数的大小关系',
        prompt: '输入两个整数，分别处理大于、小于和相等三种关系。',
        explanation:
          '先比较，再按互斥分支输出关系；相等只能落入一个分支，不能同时输出大于和小于。',
      },
      {
        title: '一年中的星期',
        prompt: '根据 1 到 365 的日期编号，计算是星期几。',
        explanation:
          '利用 (编号 - 1) 除以 7 的余数映射到星期；取余前减一是为了从编号 1 对应第一天开始。',
      },
      {
        title: '数字数位和',
        prompt: '输入非负整数，使用循环计算所有十进制数位的和。',
        explanation:
          '每轮用 n % 10 取末位并累加，再用 n //= 10 删除末位；n 变为 0 时结束。',
      },
      {
        title: '统计奇数偶数',
        prompt: '输入十个整数，分别统计其中奇数和偶数的个数。',
        explanation:
          '每轮根据 n % 2 更新对应计数器，两个计数器都必须在循环前初始化为 0。',
      },
      {
        title: '最高分与平均分',
        prompt: '输入一组有效成绩，输出最高分和平均分，不依赖排序。',
        explanation:
          '一次循环维护总和、数量和当前最大值；最大值从首个成绩初始化，避免把 0 当成最高分。',
      },
      {
        title: '密码机会',
        prompt: '最多允许三次输入正确密码，成功或次数用完时停止询问。',
        explanation:
          '用有限循环控制次数，成功时 break；循环结束后根据是否成功决定提示，不能只看次数。',
      },
      {
        title: '跳过非正数',
        prompt: '处理一组数，只累加正数并报告跳过了几个无效数。',
        explanation:
          '循环中条件判断当前值，非正数更新跳过计数并 continue，正数才加入总和。',
      },
      {
        title: '九九乘法表',
        prompt: '使用嵌套循环输出下三角形九九表，每行项目数量逐行增加。',
        explanation:
          '外层控制行，内层从 1 到当前行号；每次输出使用同一组行列，行末再换行。',
      },
      {
        title: '重复输入校验',
        prompt: '反复读取价格，直到输入大于 0 的数才结束，并安全处理非数字。',
        explanation:
          '条件循环配合 try 转换和正数检查；只有两项都成立才改变状态结束循环。',
      },
      {
        title: '整数的位数',
        prompt: '输入正整数，计算它共有多少位，不把数字转成字符串。',
        explanation:
          '每轮用整除 10 去掉一位并计数，直到值变成 0；正整数至少有一位，追踪表可验证。',
      },
      {
        title: '条件覆盖检查',
        prompt: '审查“大于等于 60 输出合格、小于 60 输出不合格”的代码边界。',
        explanation:
          '两个条件互补且无遗漏，应测试 59、60、61；不能出现 60 同时进入或都不进入的矛盾。',
      },
      {
        title: '数字收藏器',
        prompt: '输入若干整数，以 0 结束，输出其中正数的总和。',
        explanation:
          '0 是结束标记，不参与计算；读取后先判断是否结束，否则再判断正负并累加。',
      },
      {
        title: '循环不变量说明',
        prompt:
          '解释求和循环每轮开始前“已处理数据的和保存于 total”为何始终成立。',
        explanation:
          '初始化时尚未处理数据，总和为 0；每轮处理一个值并立即加入，因此不变量保持到循环结束。',
      },
      {
        title: '完成可测试流程',
        prompt:
          '制作一个支持范围检查、分类统计和提前结束的练习程序，并附边界样例。',
        explanation:
          '把输入、校验、更新与结束条件分开；测试最小、最大、零个和达到提前结束条件的输入。',
      },
    ],
  },
  {
    key: 'python-functions',
    subjectCode: 'python',
    editorKind: 'python',
    terms: [
      {
        term: '函数定义',
        definition: '使用 def 声明函数名、参数和函数体，为一段可复用规则命名',
      },
      {
        term: '函数调用',
        definition: '使用函数名和实际参数启动函数体执行并接收返回值',
      },
      {
        term: '形参',
        definition: '函数定义中用于接收每次调用所传数据的局部变量名',
      },
      { term: '实参', definition: '调用函数时实际提供给形参的值或表达式' },
      {
        term: '返回值',
        definition: '函数通过 return 交给调用方的结果，可以保存或继续计算',
      },
      {
        term: '局部变量',
        definition: '在函数内部创建，默认只能在该函数作用域中访问的变量',
      },
      {
        term: '模块',
        definition: '保存 Python 定义和语句、可供其他程序导入使用的文件',
      },
      {
        term: '标准库',
        definition: '随 Python 提供、无需另行安装即可导入的模块集合',
      },
      {
        term: '递归',
        definition: '函数在缩小问题规模的前提下直接或间接调用自身',
      },
      {
        term: '默认参数',
        definition: '函数定义中为参数预先给出的值，调用时可省略对应实参',
      },
    ],
    judgments: [
      [0, 1],
      [2, 2],
      [4, 4],
      [6, 7],
      [8, 8],
    ],
    groups: GROUPS,
    applied: [
      {
        title: '成绩等级函数',
        prompt: '编写 grade(score)，根据有效成绩返回一个等级字符串。',
        explanation:
          '函数接收一个参数，内部判断并直接 return 对应等级；不要既 return 又在函数内 print 造成职责混乱。',
      },
      {
        title: '矩形面积与周长',
        prompt: '分别编写面积和周长函数，不把输出语句放入计算函数。',
        explanation:
          '两个函数都接收长宽并返回数值，调用方负责格式化；这样返回结果还能继续参与比较和运算。',
      },
      {
        title: '范围内的整数和',
        prompt: '编写 sum_range(start, end)，返回从 start 到 end 的整数之和。',
        explanation:
          '检查 start 是否大于 end，再用循环累加并返回总和；函数不应修改外部调用方的计数器。',
      },
      {
        title: '最大值函数',
        prompt: '不调用 max，编写返回三个数最大值的函数。',
        explanation:
          '先假定第一个数为候选最大值，再依次与另外两个数比较并更新，最后返回候选值。',
      },
      {
        title: '闰年判断函数',
        prompt: '编写 is_leap(year) 返回布尔值，并测试世纪年。',
        explanation:
          '能被 400 整除或能被 4 整除但不能被 100 整除时返回 True；用 and、or 和 not 准确表达组合。',
      },
      {
        title: '统计正数',
        prompt: '函数接收整数列表，返回正数个数而不修改原列表。',
        explanation:
          '遍历时只读取元素并增加局部计数，最后返回计数；没有赋值或修改列表就保持调用方数据不变。',
      },
      {
        title: '可变默认参数',
        prompt: '排查函数默认列表在多次调用间保留旧数据的问题。',
        explanation:
          '默认值在定义时只创建一次，不要在默认参数中直接共享可变列表；可在函数内创建新列表或使用 None。',
      },
      {
        title: '温度转换模块',
        prompt: '把温度转换函数放入独立模块，并由另一个文件导入调用。',
        explanation:
          '模块只定义函数和少量常量，入口程序通过 import 使用；调用时写清楚模块名避免同名函数混淆。',
      },
      {
        title: '命令行选项',
        prompt: '编写带默认参数的问候函数，允许调用方改变标点或称呼。',
        explanation:
          '经常不变的选项可放默认参数，调用时仅传需要覆盖的关键字；默认值仍应是不可变类型。',
      },
      {
        title: '递归倒计数',
        prompt: '编写 countdown(n)，依次返回或输出从 n 到 0 的数据并正确停止。',
        explanation:
          'n 小于 0 时是基线；否则先处理当前数，再以 n - 1 调用自身，规模每轮减小以确保终止。',
      },
      {
        title: '递归求列表和',
        prompt: '用递归计算非正整数列表的元素和，说明基线和规模变化。',
        explanation:
          '空列表返回 0；非空列表返回首元素加其余列表的递归和，问题长度每次减一。',
      },
      {
        title: '函数返回值调试',
        prompt:
          '某函数能打印结果，但接收结果得到 None，修改接口使调用方取得数值。',
        explanation:
          '没有 return 的函数默认返回 None；若调用方需要计算，应 return 计算结果并由最外层统一显示。',
      },
      {
        title: '拆分文本统计',
        prompt: '把一个长脚本拆成读取、统计和格式化三个函数。',
        explanation:
          '读取返回数据，统计接收数据并返回结构化结果，格式化接收结果生成文本；函数之间通过参数和返回值联系。',
      },
      {
        title: '默认参数顺序',
        prompt: '修正一个默认参数位于必须参数之前的函数定义，并解释原因。',
        explanation:
          'Python 要求有默认值的参数位于没有默认值的参数之后；调整顺序或让调用方使用关键字实参。',
      },
      {
        title: '发布工具模块',
        prompt: '为日期计算工具编写用途说明、参数含义和三组自测样例。',
        explanation:
          '公开函数应说明输入范围、返回值和失败情况；样例覆盖普通日期、月末和闰年，便于后续重构。',
      },
    ],
  },
  {
    key: 'python-data',
    subjectCode: 'python',
    editorKind: 'python',
    terms: [
      {
        term: '列表',
        definition: '按插入顺序保存多个元素、可用整数下标读取和修改的可变序列',
      },
      {
        term: '元组',
        definition: '按顺序保存多个元素且创建后内容不能修改的序列',
      },
      {
        term: '字典',
        definition: '保存键到值映射、通常按键访问对应数据的可变容器',
      },
      { term: '集合', definition: '保存不重复元素并支持快速成员判断的容器' },
      {
        term: '嵌套记录',
        definition: '在列表等容器中保存字典，用多个字段描述一条完整数据',
      },
      {
        term: '文件编码',
        definition: '规定文本字符如何转换成文件字节及反向解读的规则',
      },
      {
        term: 'with 语句',
        definition: '建立上下文，在代码块结束或发生异常时自动释放文件等资源',
      },
      {
        term: 'CSV',
        definition: '以分隔符组织多行多列表格数据、首行常用于表头的文本格式',
      },
      {
        term: '数据清洗',
        definition: '识别并处理缺失、重复、类型错误或异常数据的过程',
      },
      {
        term: '键不存在错误',
        definition: '使用字典中不存在的键直接读取值时产生的 KeyError',
      },
    ],
    judgments: [
      [0, 0],
      [2, 3],
      [4, 4],
      [6, 7],
      [9, 9],
    ],
    groups: GROUPS,
    applied: [
      {
        title: '名单去重保序',
        prompt: '保留报名名单第一次出现的顺序，同时删除重复姓名。',
        explanation:
          '用集合记录已见姓名，再用列表保存第一次出现的项目；集合负责判断，列表负责顺序。',
      },
      {
        title: '成绩查询字典',
        prompt: '使用学号到成绩的字典查询成绩，学号不存在时给出提示。',
        explanation:
          '用 in 或 get 安全查询再区分零分与不存在；不要用 0 作为所有缺失值的标记而不加说明。',
      },
      {
        title: '借阅记录统计',
        prompt: '从含书名、借阅天数的记录列表中统计每本书的总天数。',
        explanation:
          '遍历记录读取书名和天数，以书名为键累积到字典；第一次遇到某书时先建立默认值。',
      },
      {
        title: '文本笔记保存',
        prompt: '读取用户输入的多行笔记并保存到 UTF-8 文本文件，随后原样读回。',
        explanation:
          '用 with 和 encoding="utf-8" 写入，每行按约定分隔；读回时保留或显式处理行尾并验证内容一致。',
      },
      {
        title: 'CSV 成绩汇总',
        prompt: '读取带表头的 CSV，计算每名学生的总分并写入新的汇总 CSV。',
        explanation:
          '用 csv 模块按表头取字段，转换成绩为数值后求和；输出时保留表头和中文编码约定。',
      },
      {
        title: '缺失值处理',
        prompt: '运动记录中某天步数为空，保留该天但计算平均值时排除缺失值。',
        explanation:
          '先识别空字符串并记录缺失数量，只有有效数值参与总和和数量；报告平均值时说明有效样本数。',
      },
      {
        title: '异常数字清洗',
        prompt: 'CSV 的年龄列混入文字，输出可定位到行号的问题报告。',
        explanation:
          '逐行转换并捕获转换错误，记录行号和原值，不把无效数据悄悄当 0；有效行继续处理。',
      },
      {
        title: '计数器',
        prompt: '统计一段英文中每个字母出现的次数，忽略大小写和空格。',
        explanation:
          '统一转换为小写并跳过非目标字符，用字典累计；查询键前使用默认值避免首次计数报错。',
      },
      {
        title: '集合找共同项',
        prompt: '比较两个班的选课名单，输出共同课程和只在一个班出现的课程。',
        explanation:
          '转换为集合后用交集与对称差；输出前排序以便稳定比较，同时说明重复报名已被集合合并。',
      },
      {
        title: '列表修改陷阱',
        prompt:
          '两个变量赋值同一个列表后，修改其中一个为何影响另一个，如何复制。',
        explanation:
          '赋值让两个名字指向同一列表对象；需要独立列表时用 list.copy() 或 list(原列表) 创建浅复制。',
      },
      {
        title: '词频排序报告',
        prompt: '统计词频后按次数从高到低输出前五个词，次数相同按词排序。',
        explanation:
          '字典累计后对项目排序，排序键同时包含负次数和词本身；切片取前五个避免误取全部。',
      },
      {
        title: '多文件路径',
        prompt: '程序从不同工作目录启动时找不到数据文件，改为稳定定位。',
        explanation:
          '根据当前脚本位置构造数据文件绝对路径，不依赖启动目录；创建输出目录时先检查是否存在。',
      },
      {
        title: '空文件与空行',
        prompt: '读取只有表头的 CSV 时输出零条汇总而不是异常。',
        explanation:
          '跳过表头后列表为空属正常输入；总和和计数有合理初值，最终输出明确为 0 条记录。',
      },
      {
        title: '列表与字典选择',
        prompt: '任务需要按学号频繁查询对应姓名，比较列表遍历与字典查找。',
        explanation:
          '已知学号查姓名时字典可按值找到对应项，平均比较次数更少；需要保持顺序展示时再单独排序输出。',
      },
      {
        title: '完成记录分析器',
        prompt: '读取学习记录 CSV，清洗错误行，统计每人总时长并保存分析报告。',
        explanation:
          '把读取、校验、统计、输出拆成独立函数；报告包含有效与无效数量，失败提示能指出源文件和行号。',
      },
    ],
  },
  {
    key: 'cpp-basics',
    subjectCode: 'cpp',
    editorKind: 'cpp',
    terms: [
      {
        term: '源程序',
        definition: '由程序员编写、尚未经过编译的 C++ 文本代码',
      },
      {
        term: '编译',
        definition: '把符合规则的源程序转换为目标代码并报告语法问题的过程',
      },
      {
        term: '主函数',
        definition: 'C++ 程序开始执行的函数，通常写作 int main()',
      },
      {
        term: '变量',
        definition: '具有名字、类型和存储空间，可在程序运行中保存一个值的对象',
      },
      {
        term: '整型溢出',
        definition:
          '运算结果超出所用整数类型能够表示的范围，结果不再符合数学值',
      },
      {
        term: '整除',
        definition: '两个整数相除时丢弃小数部分、只保留整数商的运算结果',
      },
      {
        term: '取余运算',
        definition: '求整数除法的余数，结果符号与具体语言规则相关',
      },
      {
        term: '字符型',
        definition: 'char 类型，用于保存一个基本字符并参与字符编码相关运算',
      },
      {
        term: '输入输出流',
        definition: '通过 cin 和 cout 在程序与标准输入输出之间传递数据的对象',
      },
      {
        term: '调试输出',
        definition: '为了观察中间状态而临时显示变量或执行位置的信息',
      },
    ],
    judgments: [
      [0, 1],
      [2, 2],
      [4, 4],
      [6, 7],
      [8, 8],
    ],
    groups: GROUPS,
    applied: [
      {
        title: '两数之和',
        prompt: '输入两个整数，输出它们的和。',
        explanation:
          '用两个 int 变量接收输入，表达式 a + b 的结果直接输出；应测试负数和接近类型边界的数据。',
      },
      {
        title: '长方形周长',
        prompt: '输入长和宽，输出长方形周长。',
        explanation:
          '周长是 2 * (长 + 宽)，先加后乘；括号不能省略，否则只把宽乘 2。',
      },
      {
        title: '分钟换算',
        prompt: '输入总分钟数，输出小时数和剩余分钟数。',
        explanation:
          '小时用整数除以 60，余数用对 60 取余；两项计算均使用原始总分钟数。',
      },
      {
        title: '三位数数位和',
        prompt: '输入一个三位正整数，输出百位、十位、个位之和。',
        explanation:
          '百位用 n / 100，十位用 n / 10 % 10，个位用 n % 10；整除与取余顺序影响结果。',
      },
      {
        title: '秒表拆分',
        prompt: '把总秒数换算为小时、分钟、秒并按规定格式输出。',
        explanation:
          '逐级整除和取余，小时取 n / 3600，分钟取剩余秒数 / 60，最后保留不足一分钟的秒数。',
      },
      {
        title: '平均数输出',
        prompt: '输入三个整数，输出精确到两位小数的平均值。',
        explanation:
          '累加后转换为浮点再除以 3，使用定点格式控制小数位；整数除法会提前丢失小数部分。',
      },
      {
        title: '字符相邻值',
        prompt: '输入一个大写字母，输出它后面的一个字母。',
        explanation:
          'char 保存字符，在字母连续编码前提下加 1 后按字符输出；应说明只处理 A 到 Y 的输入范围。',
      },
      {
        title: '分组与余数',
        prompt: '把 n 名同学每 6 人一组，输出组数和剩余人数。',
        explanation:
          '完整小组数是 n / 6，剩余人数是 n % 6；若空余也要安排一组，应另外判断余数是否大于 0。',
      },
      {
        title: '交换两个变量',
        prompt: '输入两个数并交换保存它们的变量，再按新顺序输出。',
        explanation:
          '先用临时变量保存其中一个值，再覆盖，最后写回临时值；直接连续赋值会丢失原值。',
      },
      {
        title: '体积计算',
        prompt: '输入长宽高，以整数和浮点数两种方式输出体积并比较差异。',
        explanation:
          '体积是三者乘积；选择 float 或 double 后按精度输出，整数乘法需注意范围是否溢出。',
      },
      {
        title: '输出对齐',
        prompt: '输出三行商品名称和右对齐价格表，使小数位一致。',
        explanation:
          '使用 setw 设置宽度、setprecision 和 fixed 控制小数位；列宽只影响下一次输出，需要逐项设置。',
      },
      {
        title: '运算顺序',
        prompt: '计算并比较 a + b * c、 (a + b) * c 与 a / b * c 的差异。',
        explanation:
          '乘除优先且同级从左到右，括号改变结合顺序；当 a、b 为整数时先除后乘会丢失精度。',
      },
      {
        title: '边界与溢出预判',
        prompt:
          '说明 100000 乘 100000 若存入 int 为什么可能出错，并改用合适类型。',
        explanation:
          '结果 10^10 超过常见 32 位 int 的最大值；至少一个操作数使用 long long 后再运算，并检查目标类型范围。',
      },
      {
        title: '零值初始化',
        prompt: '累计若干输入时，解释为什么累加变量必须在读取前赋初值。',
        explanation:
          '自动变量没有可靠初始值时读取是未定义行为；累加器应初始化为与运算单位一致的 0。',
      },
      {
        title: '完成格式化换算器',
        prompt:
          '制作一个输入整数并输出单位、余数及两位小数的换算程序，覆盖边界样例。',
        explanation:
          '输入后分别用整除、取余和浮点转换计算，输出格式明确；样例包含 0、临界值和较大合法值。',
      },
    ],
  },
  {
    key: 'cpp-flow',
    subjectCode: 'cpp',
    editorKind: 'cpp',
    terms: [
      {
        term: '关系表达式',
        definition: '使用大于、小于或相等等运算符比较两个值并产生真假的表达式',
      },
      {
        term: '逻辑与',
        definition:
          '两个条件都为真时整个表达式才为真，并具有短路求值特性的运算',
      },
      {
        term: 'if-else 分支',
        definition: '条件为真执行一组语句，否则执行另一组互斥语句的结构',
      },
      {
        term: '循环变量',
        definition:
          '计数循环中负责初始化、判断和更新，用来控制执行次数与当前轮次的变量',
      },
      {
        term: '循环不变量',
        definition:
          '循环开始前成立且每轮执行后仍成立的关于变量关系或状态的断言',
      },
      {
        term: '值传递',
        definition:
          '调用函数时把实参的值复制给形参，函数内修改形参不直接改变实参',
      },
      {
        term: '返回类型',
        definition: '函数声明中规定函数通过 return 返回结果的数据类型',
      },
      {
        term: '穷举',
        definition: '在明确范围内依次检查候选方案，并通过条件保留符合要求者',
      },
      {
        term: '模拟',
        definition: '用变量记录当前状态，按题目规则逐轮更新来重现过程',
      },
      {
        term: '无限循环',
        definition: '循环条件无法变为假且循环体中没有有效退出方式的状态',
      },
    ],
    judgments: [
      [0, 0],
      [2, 1],
      [3, 4],
      [5, 5],
      [8, 9],
    ],
    groups: GROUPS,
    applied: [
      {
        title: '整数分类器',
        prompt: '输入一个整数，输出它是正数、负数还是零。',
        explanation:
          '先判断大于 0，再判断小于 0，其余为零；三个分支互斥且覆盖全部整数。',
      },
      {
        title: '三位数回文检查',
        prompt: '输入三位正整数，判断它是否为回文数。',
        explanation:
          '比较百位 n / 100 与个位 n % 10；十位在中间不影响三位回文条件，同时验证范围为 100 到 999。',
      },
      {
        title: '分段函数',
        prompt: '按 x 小于 0、等于 0、大于 0 三段计算并输出 y 值。',
        explanation:
          '三个区间分别对应不同表达式，按严格边界划分；使用浮点输入时输出精度按题目要求控制。',
      },
      {
        title: '数字数位和',
        prompt: '输入正整数，循环计算十进制数位和。',
        explanation:
          '每轮先用 n % 10 取当前个位累加，再用 n /= 10 缩小；当 n 为 0 时所有数位已经处理。',
      },
      {
        title: '最大公约数',
        prompt: '用欧几里得算法计算两个正整数的最大公约数。',
        explanation:
          '令 r = a % b，随后用 b 替换 a、r 替换 b，直到 b 为 0；此时的 a 为最大公约数。',
      },
      {
        title: '素数判断',
        prompt: '判断一个大于 1 的整数是否为素数，并在必要时提前结束。',
        explanation:
          '只需检查从 2 到平方根的潜在因数，一旦整除即可判定不是；平方根以后不会出现成对的新因数。',
      },
      {
        title: '分段计费函数',
        prompt: '编写函数，根据用电量分段计算费用并返回总费用。',
        explanation:
          '函数接收用量，依次计算各区间数量乘以单价，最后 return 总费用；边界值应只落入一个计费段。',
      },
      {
        title: '函数交换',
        prompt: '编写看似交换两个数却无效的函数，解释值传递并给出返回方案。',
        explanation:
          '形参只是实参副本，交换副本不影响调用方；可返回 pair，或仅在接口明确时使用引用参数。',
      },
      {
        title: '约数枚举',
        prompt: '输入 n，输出所有正整数约数，不借助数组保存全部结果。',
        explanation:
          '从 1 枚举到 n，n % i == 0 时输出；若只找成对约数，必须单独处理平方根避免遗漏和重复。',
      },
      {
        title: '百钱买百鸡',
        prompt: '用穷举求公鸡、母鸡和小鸡的整数数量组合，覆盖所有正整数限制。',
        explanation:
          '确定每类数量的非负范围和费用等式，第三类由总数推出；保留满足总价和数量约束的所有方案。',
      },
      {
        title: '排队时间模拟',
        prompt: '每一分钟队首窗口处理一人，其他人等待，输出指定时长后的队伍。',
        explanation:
          '维护一个有序状态，每轮按题意移动或删除队首；如果使用数组，更新后要缩短有效长度。',
      },
      {
        title: '循环不变量验证',
        prompt:
          '说明求和循环结束后 total 等于前 i 项之和，变量更新顺序为何重要。',
        explanation:
          '每轮先把第 i 项加入 total，再增加 i；若先增加 i 而仍加旧项，就会漏项或重复。',
      },
      {
        title: '提前终止条件',
        prompt: '在整数序列中查找目标，找到后立即结束并报告首次位置。',
        explanation:
          '循环中先比较当前值，相等就保存位置并 break；循环结束后根据是否找到决定输出，避免报告最后一次。',
      },
      {
        title: '条件顺序修正',
        prompt: '修正判断“大于 60、大于 80、大于 90”永远进不了后两段的代码。',
        explanation:
          '较宽条件先成立会遮住严格条件；应从大于 90 开始逐段向下，或用互斥区间明确范围。',
      },
      {
        title: '完成多函数测试',
        prompt: '为素数、约数和分段计费函数编写统一程序，附正常与边界测试。',
        explanation:
          '每个函数保持独立输入输出，主程序只负责调用和显示；分别测试最小值、临界值、素数与合数。',
      },
    ],
  },
  {
    key: 'cpp-arrays',
    subjectCode: 'cpp',
    editorKind: 'cpp',
    terms: [
      {
        term: '数组',
        definition:
          '在连续存储区域中保存一组同类型元素、通过下标访问的数据结构',
      },
      {
        term: '下标',
        definition: '用来指出数组中某个元素位置、从 0 开始编号的整数',
      },
      {
        term: '数组越界',
        definition: '访问了不在合法下标范围内的数组元素，会产生未定义行为',
      },
      {
        term: '遍历',
        definition: '按照确定顺序依次访问一组元素，常用于累计、查找和输出',
      },
      {
        term: '前缀最大值',
        definition: '某个位置及其之前所有元素中的最大值，可边遍历边更新',
      },
      {
        term: '相邻关系',
        definition: '当前元素与前一个或后一个元素之间的大小、差或相等关系',
      },
      {
        term: 'string 类型',
        definition: 'C++ 标准库提供的可保存、读取和修改字符序列的字符串类型',
      },
      {
        term: '字符编码',
        definition: '把字符映射为可参与比较、计算的整数值的规则',
      },
      {
        term: '状态模拟',
        definition: '用变量记录当前局面，并按照顺序执行每轮规则更新的过程',
      },
      {
        term: '剪枝',
        definition: '利用约束提前排除不可能产生正确结果的搜索分支',
      },
    ],
    judgments: [
      [0, 0],
      [1, 2],
      [4, 4],
      [6, 7],
      [8, 8],
    ],
    groups: GROUPS,
    applied: [
      {
        title: '数组求和与平均',
        prompt: '读入 n 个整数，输出总和与精确到两位小数的平均值。',
        explanation:
          '用 long long 或按数据范围选择总和类型，循环遍历一次；平均值转换浮点后用 n 相除。',
      },
      {
        title: '最大值及位置',
        prompt: '读入一个数组，输出最大值和它第一次出现的下标。',
        explanation:
          '先把首元素设为最大值和位置，仅遇到严格更大值时更新，因此相等时保留第一次位置。',
      },
      {
        title: '数组逆序',
        prompt: '不使用额外数组，把给定数组原地反转。',
        explanation:
          '交换 i 与 n - 1 - i，i 只需走到 n / 2 前；中间元素无需交换，越界条件要避免重复交换。',
      },
      {
        title: '删除指定值',
        prompt: '把数组中所有等于给定值的元素删除并输出剩余元素。',
        explanation:
          '用写位置记录新长度，逐项读取原数据；不等于目标时写入并推进，最后只输出前新长度项。',
      },
      {
        title: '最长连续上升段',
        prompt: '输出数组中连续严格递增区段的最大长度。',
        explanation:
          '维护当前长度和答案；当前项大于前一项则加一，否则重置为 1，每次更新最大答案。',
      },
      {
        title: '字符分类统计',
        prompt: '输入一行不含空格文本，统计大写字母、小写字母和数字个数。',
        explanation:
          '遍历每个 char，按范围判断并更新三个计数器；条件要互斥且只处理规定字符类别。',
      },
      {
        title: '回文字符串',
        prompt: '判断 string 是否为回文，只比较首尾成对字符。',
        explanation:
          '左右指针从两端向中间移动，遇不相同返回否；循环在左指针不再小于右指针时结束。',
      },
      {
        title: '统计单词字母',
        prompt: '输入英文句子，统计不同字母出现次数，大小写视为相同。',
        explanation:
          '按规则统一大小写后映射到计数数组；数组长度为 26，下标由字符减参考字母得到。',
      },
      {
        title: '子串出现次数',
        prompt:
          '统计一个字符串在另一个字符串中作为连续片段出现的次数，包括重叠位置。',
        explanation:
          '依次检查每个可能的起点，比较所有对应字符；允许重叠时下一个起点只前进一位。',
      },
      {
        title: '传球模拟',
        prompt: '若干人围成圈传球，每轮传给下一个人，输出若干轮后持球者。',
        explanation:
          '持球位置初始化为 0，每轮加一并在等于人数时回到 0；也可以直接用总步数对人数取余。',
      },
      {
        title: '队列移动',
        prompt: '模拟队首离开、队尾加入和查询队首三种操作，输出每次查询结果。',
        explanation:
          '用数组保存有效队员和头尾范围，避免每轮整体搬移；操作后的有效长度必须一致。',
      },
      {
        title: '电梯请求模拟',
        prompt: '按时间顺序处理楼层请求，输出每一步运动方向和到达楼层。',
        explanation:
          '维护当前楼层、方向和目标，逐层更新直到到达目标；相同楼层请求不应产生不必要移动。',
      },
      {
        title: '枚举数字组合',
        prompt: '找出三位数中各位数字互不相同且数位和为给定值的全部整数。',
        explanation:
          '分别枚举百、十、个位，利用范围约束和不等关系剪枝，再检查数位和；枚举范围要覆盖 100 到 999。',
      },
      {
        title: '下标与边界检查',
        prompt: '程序读入 n 后循环到 n 时多输出一个数，定位数组边界问题。',
        explanation:
          '长度 n 的数组合法下标是 0 到 n - 1；输出循环的条件应为 i < n，而不是 i <= n。',
      },
      {
        title: '完成文本统计器',
        prompt: '制作可统计字符、词频并去除重复词的程序，附多行和空输入测试。',
        explanation:
          '先明确空白与大小写规则，再遍历更新统计；空输入、单个词和重复词应分别验证边界。',
      },
    ],
  },
  {
    key: 'cpp-algorithms',
    subjectCode: 'algorithms',
    editorKind: 'cpp',
    terms: [
      {
        term: '时间复杂度',
        definition: '用输入规模增长时基本操作数量的增长趋势衡量算法耗时的方法',
      },
      {
        term: '大 O 记号',
        definition: '忽略常数与低阶项、描述操作数量增长上界的记号',
      },
      {
        term: '选择排序',
        definition:
          '每轮从未排序区选择最小或最大元素放到已排序区末端的排序方法',
      },
      {
        term: '二分查找',
        definition: '在数据满足有序性时每次排除一半候选区间的查找方法',
      },
      {
        term: '前缀和',
        definition: '数组中从首项到当前位置各项累计值构成的数组',
      },
      {
        term: '差分数组',
        definition: '记录相邻项变化量，使一次区间加法只需修改两个端点的方法',
      },
      {
        term: '双指针',
        definition: '用两个有明确含义的位置协同移动以减少重复扫描的方法',
      },
      {
        term: '滑动窗口',
        definition:
          '维护一个连续区段并让左右端点按规则移动以处理区间约束的方法',
      },
      {
        term: '循环不变量',
        definition: '在每轮前后都成立、可用来证明算法正确性的状态关系',
      },
      {
        term: '反例',
        definition: '满足输入条件却使算法结论或候选策略失效的一组具体数据',
      },
    ],
    judgments: [
      [0, 1],
      [2, 2],
      [4, 4],
      [6, 7],
      [9, 9],
    ],
    groups: GROUPS,
    applied: [
      {
        title: '选择排序过程',
        prompt: '实现选择排序并输出每一轮交换后的数组。',
        explanation:
          '第 i 轮在 i 到 n - 1 中找最小值并交换到 i；已排序区从 i + 1 开始，循环次数为 n - 1。',
      },
      {
        title: '有序数组二分',
        prompt: '在非递减数组中查找目标第一次出现的位置。',
        explanation:
          '相等时不要立即结束，记下答案后继续搜索左半区；区间用 left <= right 可覆盖所有候选。',
      },
      {
        title: '二分答案边界',
        prompt: '在一个包含重复元素的升序数组中统计等于目标的个数。',
        explanation:
          '分别求第一个大于等于目标和第一个大于目标的边界，两位置之差即为数量；两个边界必须使用一致定义。',
      },
      {
        title: '区间和查询',
        prompt: '预处理前缀和后回答多次 l 到 r 的闭区间元素和。',
        explanation:
          '前缀数组第 i 项保存前 i 个元素之和，区间答案是 prefix[r] - prefix[l - 1]；下标要按 1 基或 0 基统一。',
      },
      {
        title: '批量区间增加',
        prompt: '对同一数组执行多次区间加一，最后输出每个位置的值。',
        explanation:
          '每次修改差分数组的 l 加一、r + 1 减一，全部操作后计算前缀恢复；r 为末位时只修改 l。',
      },
      {
        title: '两数之和有序版',
        prompt: '在升序数组中找一对元素和等于目标，输出其下标。',
        explanation:
          '左指针在首、右指针在尾；和小则增大左值，和过大则减小右值，相等即找到一组。',
      },
      {
        title: '最长不重复字符窗口',
        prompt: '求字符串中不含重复字符的最长子串长度。',
        explanation:
          '右端逐项扩张并记录最近位置，左端移动到重复字符之后；窗口始终满足无重复不变量。',
      },
      {
        title: '定长子数组最大和',
        prompt: '求长度恰好为 k 的连续子数组最大元素和。',
        explanation:
          '先计算首个窗口和，之后每步减去离开元素并加上进入元素；只比较长度为 k 的完整窗口。',
      },
      {
        title: '合并两个有序数组',
        prompt: '把两个升序数组合并为一个升序数组，保持相等元素的稳定顺序。',
        explanation:
          '比较两数组未取部分的首项，取较小者；一方用尽后复制另一方剩余部分，稳定性由相等时优先取左数组保证。',
      },
      {
        title: '逆序对计数',
        prompt: '用分治思想统计数组中前大后小的数对数量。',
        explanation:
          '递归统计左右半区，合并时若右侧元素小于左侧当前元素，则左侧剩余元素都能与它构成逆序对。',
      },
      {
        title: '操作次数估计',
        prompt: '比较 n = 100000 时 O(n²) 与 O(n log n) 的近似增长差异。',
        explanation:
          'n² 约为 10^10，n log₂n 约为 1.7 × 10^6；常数不能改变规模变大后的巨大差距。',
      },
      {
        title: '贪心找零反例',
        prompt:
          '为面值 1、3、4 的硬币构造一个“每次取最大面值”不是最少枚数的金额。',
        explanation:
          '金额 6 时贪心选 4 + 1 + 1 共 3 枚，而 3 + 3 只需 2 枚；同一规则在简单面值上有效不能推出处处最优。',
      },
      {
        title: '滑动窗口约束恢复',
        prompt: '窗口和超过限制时如何移动左端并继续寻找合法区间。',
        explanation:
          '窗口和超限时反复减去左端并右移，直到重新合法；当前右端加入后，所有以它结尾且合法的候选不会丢失。',
      },
      {
        title: '正确性说明',
        prompt: '用不变量说明双指针为什么不会漏掉和为目标的数对。',
        explanation:
          '当最小与最大之和小于目标时，最小元素与任何更小右端都更不可能达标，可以安全右移左端；对称处理过大情况。',
      },
      {
        title: '完成算法测试集',
        prompt: '为二分边界、前缀和与滑动窗口各设计正常、最小和重复值测试。',
        explanation:
          '测试应包含单元素、空候选的合法定义、全部相等、首尾目标和重复边界；同时用手算小数据核对答案。',
      },
    ],
  },
  {
    key: 'cpp-structures',
    subjectCode: 'algorithms',
    editorKind: 'cpp',
    terms: [
      {
        term: '栈',
        definition: '只在一端插入和删除、按后进先出规则管理数据的数据结构',
      },
      {
        term: '队列',
        definition: '在一端加入、另一端删除、按先进先出规则管理数据的数据结构',
      },
      {
        term: '映射',
        definition: '把键与值唯一对应并支持按键查询、插入或更新值的关联结构',
      },
      {
        term: '有序集合',
        definition:
          '保存不重复元素并按比较顺序支持查找、删除和相邻项访问的集合',
      },
      {
        term: '树',
        definition:
          '由节点和父子关系组成、除根外每个节点只有一个父节点的无环连通结构',
      },
      {
        term: '深度',
        definition: '树中从根到某节点路径上的边数，根节点的深度通常为 0',
      },
      {
        term: '深度优先搜索',
        definition:
          '沿一条路径尽可能深入，无法继续时返回再探索其他分支的遍历方法',
      },
      {
        term: '广度优先搜索',
        definition: '从起点按离起点边数由少到多逐层访问节点的遍历方法',
      },
      {
        term: '访问标记',
        definition: '记录节点或状态是否已经处理，防止图搜索重复进入的辅助信息',
      },
      {
        term: '最短路径边数',
        definition:
          '无权图中两点之间所需经过的最少边数，可由广度优先逐层首次到达得到',
      },
    ],
    judgments: [
      [0, 0],
      [1, 2],
      [3, 4],
      [6, 7],
      [8, 9],
    ],
    groups: GROUPS,
    applied: [
      {
        title: '括号匹配检查',
        prompt: '用栈判断只含圆括号的表达式是否完全匹配。',
        explanation:
          '遇左括号入栈，遇右括号先检查栈非空再弹出；扫描结束后栈为空才表示全部配对。',
      },
      {
        title: '邻近重复删除',
        prompt: '反复删除字符串中相邻且相同的一对字符，输出最终结果。',
        explanation:
          '当前字符与栈顶相同则弹出，否则压入；一次扫描等价于持续消除，最后按栈顺序输出。',
      },
      {
        title: '排队服务模拟',
        prompt: '按到达顺序处理窗口服务，输出每位顾客开始和结束时间。',
        explanation:
          '队列保存到达者，窗口空闲时取队首；当前时间取到达时间和窗口空闲时间的较大值。',
      },
      {
        title: '滑动窗口最大值',
        prompt: '用单调队列求所有定长窗口中的最大值。',
        explanation:
          '队列保存可能成为最大值的位置并保持值递减；加入新值时删除尾部较小者，移出窗口时删除过期队首。',
      },
      {
        title: '成绩频次映射',
        prompt: '读入多次成绩查询，输出每个成绩出现的次数。',
        explanation:
          '用映射累计频次，查询不存在键时得到 0；若范围小也可用数组，但需明确成绩上下界。',
      },
      {
        title: '共同选课统计',
        prompt: '用集合求两组选课记录的交集、并集和只在一方出现的课程。',
        explanation:
          '分别使用集合交、并和对称差操作，结果去重；若需要按课程名展示，排序保证输出顺序稳定。',
      },
      {
        title: '最近发布编号',
        prompt: '在动态整数集合中查询严格小于给定值的最小元素。',
        explanation:
          '有序集合支持向前查找前驱，不能简单用无序哈希表；查询为空时要单独处理，不自动返回 0。',
      },
      {
        title: '计算节点深度',
        prompt: '给定父子关系，计算树中每个节点的深度。',
        explanation:
          '从根向下时子深度为父深度加一；用邻接表存储并遍历，避免把无向边误走回父节点。',
      },
      {
        title: '统计树的层宽',
        prompt: '分别输出二叉树每层节点数和节点最多的层。',
        explanation:
          '深度优先可把节点深度作为参数统计数组；广度优先可在每轮处理当前层全部节点后记录数量。',
      },
      {
        title: '迷宫可达性',
        prompt: '在只能上下左右移动的方格图中判断起点能否到达终点。',
        explanation:
          '从起点标记并搜索，只进入范围内且可通行未访问的格子；队列或递归均可，关键是访问标记。',
      },
      {
        title: '方格最少步数',
        prompt: '求无障碍方格中从起点到终点只上下左右移动的最少步数。',
        explanation:
          '广度优先按步数逐层扩展，第一次到达即可停止；松弛步数或普通深度优先不能保证先得到最少步数。',
      },
      {
        title: '无权图最短路',
        prompt: '给定无权无向图和起点，输出每个连通节点到起点的最少边数。',
        explanation:
          '初始化起点距离 0，其他不可达；队列按层扩展，只在节点第一次发现时写入当前距离加一。',
      },
      {
        title: '循环依赖诊断',
        prompt: '任务存在先后依赖，判断能否安排一个完整执行顺序。',
        explanation:
          '将有向关系建模并做拓扑排序；若最终处理的结点少于总数，说明剩余部分存在环，无法满足全部先后约束。',
      },
      {
        title: '复杂操作选择',
        prompt: '比较频繁查询前驱、删除和插入时应选择映射还是有序集合。',
        explanation:
          '只需键值对应可用映射；需要按键顺序找相邻项则用有序集合或有序映射，选择由操作需求而非单次速度决定。',
      },
      {
        title: '完成综合建模',
        prompt:
          '把校园路线问题抽象为节点、边、通行条件与查询，并选择搜索算法。',
        explanation:
          '地点建节点、相邻通道建边；只求最少经过段数时用广度优先，若有不同耗时则需写明权重及相应算法。',
      },
    ],
  },
  {
    key: 'ai-foundations',
    subjectCode: 'ai',
    terms: [
      {
        term: '训练样本',
        definition: '用于让模型观察规律的一条输入记录及其相关信息',
      },
      {
        term: '特征',
        definition: '从样本中选取、可供模型计算和判断的输入属性',
      },
      {
        term: '标签',
        definition: '训练样本中希望模型学习预测的类别或数值答案',
      },
      {
        term: '分类',
        definition: '预测结果是有限类别之一的任务，例如把邮件分为两类',
      },
      {
        term: '回归',
        definition: '预测结果是连续数值的任务，例如根据条件估计用电量',
      },
      {
        term: '训练集',
        definition: '在学习阶段用于调整模型内部参数的数据集合',
      },
      {
        term: '测试集',
        definition: '在模型训练完成后用于估计对未见数据表现的独立数据集合',
      },
      {
        term: '过拟合',
        definition: '模型对训练样本细节记忆过强、在新数据上表现明显变差的现象',
      },
      {
        term: '准确率',
        definition: '预测正确的样本数占参与评价样本总数的比例',
      },
      {
        term: '数据偏差',
        definition:
          '样本没有充分代表真实使用场景而导致模型结果系统性偏向某些情况',
      },
    ],
    judgments: [
      [0, 1],
      [2, 2],
      [4, 5],
      [6, 7],
      [9, 9],
    ],
    groups: GROUPS,
    applied: [
      {
        title: '识别任务类型',
        prompt: '根据历史天气特征预测明天是否下雨，这属于分类还是回归？',
        explanation:
          '输出只有“下雨”和“不下雨”两类，因此是分类任务；若预测具体降雨毫米数则属于回归。',
      },
      {
        title: '选择有效特征',
        prompt: '判断照片中的水果种类时，哪些信息比照片文件创建时间更有用？',
        explanation:
          '颜色、形状、纹理与水果类别相关；文件时间通常与类别无关，加入无关特征可能增加噪声。',
      },
      {
        title: '训练标签要求',
        prompt: '建立植物叶片识别模型时，训练记录需要包含什么？',
        explanation:
          '每条训练样本既要提供叶片图像等特征，也要有经过确认的植物类别标签，模型才能比较预测与目标。',
      },
      {
        title: '留出测试数据',
        prompt: '为什么不能用训练模型的同一批数据作为唯一表现证据？',
        explanation:
          '模型可能只是记住训练样本，独立测试集更接近未见数据；两者隔离才能发现过拟合。',
      },
      {
        title: '准确率计算',
        prompt: '在 50 条独立测试样本中预测正确 42 条，准确率是多少？',
        explanation:
          '准确率等于 42 除以 50，即 84%；同时应查看错误分布，避免总体比例掩盖某一类别的问题。',
      },
      {
        title: '类别不均衡',
        prompt: '测试集中 95 条正常、5 条故障，模型全猜正常也有何表现？',
        explanation:
          '总体准确率是 95%，但故障召回率是 0；只看准确率会掩盖模型完全没有识别少数关键类别的问题。',
      },
      {
        title: '训练与测试差距',
        prompt: '训练集准确率 99%、测试集 61%，最合理的初步判断是什么？',
        explanation:
          '显著差距提示可能过拟合或测试数据分布不同，应检查样本划分、特征泄露和数据代表性，不能直接宣布模型优秀。',
      },
      {
        title: '样本偏差分析',
        prompt: '只收集晴天校园照片训练雨天识别器，可能造成什么限制？',
        explanation:
          '训练数据没有覆盖目标使用环境和光照条件，模型对雨天新场景缺少代表样本，表现不能由晴天结果推断。',
      },
      {
        title: '分类与回归输出',
        prompt:
          '预测明天到达图书馆的人数，与判断是否拥挤相比，输出形式有何不同？',
        explanation:
          '人数可以是连续范围内的数值，属于回归；是否拥挤是有限类别，属于分类，两者评价方式也不同。',
      },
      {
        title: '特征与标签混淆',
        prompt: '用身高、体重预测运动项目类别，哪些是特征、哪个是标签？',
        explanation:
          '身高和体重是输入特征，运动项目类别是希望预测的标签；不能把待预测答案放进输入造成泄露。',
      },
      {
        title: '独立测试原则',
        prompt:
          '同一名同学的多张照片同时出现在训练和测试集，为什么结果可能偏高？',
        explanation:
          '高度相似的个体同时出现在两侧，相当于模型提前见过测试对象；应按个体或场景分组划分以减少信息泄漏。',
      },
      {
        title: '误差分析',
        prompt:
          '分类器总体准确率很高，但总把阴影中的叶片认错，应收集什么数据？',
        explanation:
          '错误集中在特定场景，应补充不同阴影、角度和同类其他光照样本，并用同类测试集检验是否改善。',
      },
      {
        title: '人工复核边界',
        prompt: '医疗筛查模型输出低风险，能否直接替代专业人员判断？',
        explanation:
          '模型只提供概率性辅助信息，不能据此排除风险；应保留专业人员复核，并说明错误代价与适用范围。',
      },
      {
        title: '模型改进顺序',
        prompt: '训练结果不理想时，为何应先检查数据和标签再增加复杂度？',
        explanation:
          '标签错误、泄露或样本偏差会让更复杂模型学错规律；先建立可靠数据和简单基线，后续比较才有意义。',
      },
      {
        title: '设计公平测试',
        prompt:
          '为校园垃圾分类模型设计一份包含样本来源、划分和指标的测试方案。',
        explanation:
          '测试集按拍摄场景和垃圾实例与训练隔离，覆盖各类别与光照；报告总体准确率、各类别表现和错误样例。',
      },
    ],
  },
  {
    key: 'ai-evaluation',
    subjectCode: 'ai',
    terms: [
      {
        term: '真正例',
        definition: '样本实际属于正类，模型也预测为正类的结果',
      },
      {
        term: '假正例',
        definition: '样本实际属于负类，模型却错误预测为正类的误报结果',
      },
      {
        term: '真负例',
        definition: '样本实际属于负类，模型也正确预测为负类的结果',
      },
      {
        term: '假负例',
        definition: '样本实际属于正类，模型却错误预测为负类的漏报结果',
      },
      {
        term: '精确率',
        definition:
          '预测为正类的样本中实际为正类的比例，关注正类预测的准确程度',
      },
      {
        term: '召回率',
        definition:
          '实际为正类的样本中被模型正确找出的比例，关注正类是否被漏掉',
      },
      {
        term: '训练轮次',
        definition: '算法多次遍历训练数据并调整模型参数的重复过程次数',
      },
      {
        term: '验证集',
        definition:
          '训练过程中用于比较模型和选择设置的独立数据，不直接用于最终参数更新',
      },
      {
        term: '基线',
        definition:
          '简单、稳定且可复现的方案，用来判断复杂方法是否真正带来改进',
      },
      {
        term: '混淆矩阵',
        definition:
          '按真实类别和预测类别交叉计数，集中展示正确与各类错误的结构',
      },
    ],
    judgments: [
      [0, 1],
      [2, 3],
      [4, 5],
      [7, 7],
      [9, 9],
    ],
    groups: GROUPS,
    applied: [
      {
        title: '选择评价指标',
        prompt: '疾病初筛最不能接受把有病者判为无病，应重点观察哪项指标？',
        explanation:
          '漏掉实际正类会降低召回率，因此初筛应重点关注召回率，同时结合实际误报带来的复核成本。',
      },
      {
        title: '精确率含义',
        prompt:
          '系统标出 40 条垃圾邮件，其中 36 条确实是垃圾邮件，精确率是多少？',
        explanation:
          '精确率是正确正类 36 除以全部预测正类 40，等于 90%；它不说明另外未被标出的垃圾邮件有多少。',
      },
      {
        title: '召回率含义',
        prompt: '共有 50 条故障记录，系统找出 45 条，召回率是多少？',
        explanation:
          '召回率是找出的真实正类 45 除以实际正类总数 50，等于 90%；漏掉的 5 条降低了召回。',
      },
      {
        title: '假负例成本',
        prompt: '烟雾报警器把真实起火判为正常，这属于哪类错误？',
        explanation:
          '真实状态为正类而预测为负类属于假负例，也就是漏报；在安全场景通常需要重点降低。',
      },
      {
        title: '假正例成本',
        prompt: '垃圾邮件过滤器把重要通知判为垃圾邮件，这属于什么错误？',
        explanation:
          '实际为正常邮件负类却被预测为垃圾正类，是假正例误报，会导致合法信息被拦截。',
      },
      {
        title: '从指标反推场景',
        prompt: '同样高准确率的两个筛查模型，为何还需要看召回率和精确率？',
        explanation:
          '类别不平衡时多数类预测可拉高准确率；召回率反映漏报，精确率反映误报，能说明错误方向和代价。',
      },
      {
        title: '基线比较',
        prompt: '新模型准确率 82%，多数类基线也是 82%，应如何评价？',
        explanation:
          '没有超过简单基线的总体表现不能证明方法有效；还应按类别分析并比较任务真正关心的指标。',
      },
      {
        title: '验证集用途',
        prompt:
          '尝试多个学习率后，为什么不能反复用测试集挑选看起来最好的结果？',
        explanation:
          '反复根据测试集选择会让它间接参与调参，测试结果偏乐观；应使用验证集比较设置，最终再在测试集报告一次。',
      },
      {
        title: '数据泄漏检查',
        prompt: '预测付款风险时使用“是否已退款”作为输入，为什么可疑？',
        explanation:
          '退款通常发生在付款结果之后，包含未来信息会造成目标泄露；应排除结果发生后才能知道的信息。',
      },
      {
        title: '学习曲线判断',
        prompt: '训练误差持续下降而验证误差上升，意味着什么及如何处理？',
        explanation:
          '这是过拟合的典型信号，应减少模型复杂度、增加有效数据或正则化，并用早停选择验证表现合适的阶段。',
      },
      {
        title: '误差分组',
        prompt: '总体召回 85%，但小类别只有 52%，应怎样报告？',
        explanation:
          '总体值掩盖了子群体差异，应同时报告每类或每组召回率及样本量，再针对性补充数据和调整决策阈值。',
      },
      {
        title: '阈值与输出',
        prompt: '模型输出概率 0.83，是否必须把它解释为事实确定？',
        explanation:
          '概率是模型在训练和假设下的估计，不是事实保证；需要说明阈值、校准情况和不确定时如何人工复核。',
      },
      {
        title: '公平比较',
        prompt: '比较两种模型时，怎样保证差异不是来自不同数据划分？',
        explanation:
          '固定数据划分和评价指标，只改变模型方案并重复必要实验；报告波动和失败样例，避免只挑一次最高值。',
      },
      {
        title: '生成内容核验',
        prompt: '生成式工具给出流畅结论和两个来源，如何核验事实？',
        explanation:
          '不要只读文字是否连贯，应打开原始来源确认确实存在、内容相关且支持结论；计算与引用还需独立复核。',
      },
      {
        title: '形成实验报告',
        prompt: '为校园分类任务整理数据、基线、指标、错误分析和结论边界。',
        explanation:
          '报告说明样本来源与划分、基线数值、各项指标、主要错误类别及尚未覆盖场景；结论不超出证据范围。',
      },
    ],
  },
  {
    key: 'ai-safety',
    subjectCode: 'ai',
    terms: [
      {
        term: '生成式模型',
        definition: '根据已学规律和当前上下文逐步产生文字、图像等内容的模型',
      },
      {
        term: '上下文',
        definition: '模型当前能够参考的任务说明、已有对话和用户提供的材料',
      },
      {
        term: '预测概率',
        definition: '模型对候选输出可能性给出的估计，不代表对应事实必然成立',
      },
      {
        term: '提示词',
        definition: '向模型说明目标、背景、材料、限制和期望输出形式的内容',
      },
      {
        term: '事实幻觉',
        definition:
          '生成内容看似自然流畅，却包含无法被可靠来源支持或与事实冲突的信息',
      },
      {
        term: '独立核验',
        definition: '使用不是由被检查输出本身提供的可靠资料重新确认关键结论',
      },
      {
        term: '个人信息',
        definition: '能够单独或与其他信息结合识别特定自然人的信息',
      },
      {
        term: '版权',
        definition: '作者依法对其作品享有的决定使用、复制和传播等权利',
      },
      {
        term: '算法偏见',
        definition: '模型因训练数据和设计而产生对某些群体的系统性不公平表现',
      },
      {
        term: '过度依赖',
        definition:
          '使用者跳过思考、练习和核验，把判断责任直接交给自动输出的状态',
      },
    ],
    judgments: [
      [0, 0],
      [1, 2],
      [3, 3],
      [5, 6],
      [8, 9],
    ],
    groups: GROUPS,
    applied: [
      {
        title: '解释流畅输出',
        prompt: '为什么生成式模型能写出语法正确的段落却给出错误年代？',
        explanation:
          '模型学习的是内容出现的概率模式，合理表达不等于事实已核验；年代等事实需要使用可靠来源确认。',
      },
      {
        title: '补充任务约束',
        prompt: '把“写一份学习计划”改成更容易检查的请求，需要增加哪些要素？',
        explanation:
          '应说明目标、现有时间、每周可用时段、输出形式和限制；明确约束后结果才便于对照检查。',
      },
      {
        title: '保护个人隐私',
        prompt:
          '准备使用在线生成工具时，一份同学名单中的哪些信息不应直接输入？',
        explanation:
          '姓名、电话、家庭情况和可识别照片等个人信息应移除或匿名化；只提供完成任务所必需的最小信息。',
      },
      {
        title: '核验计算结论',
        prompt: '生成工具给出统计结论和计算过程，应如何确认？',
        explanation:
          '应重新计算关键步骤并检查数据总量和分母；不能用同一段输出中的另一句解释证明自身正确。',
      },
      {
        title: '追踪引用',
        prompt: '回答附带看似正式的文献标题和链接，提交前要检查什么？',
        explanation:
          '确认来源真实可访问、作者和标题匹配，并阅读原文确认确实支持对应观点；无法定位的来源不能当作证据。',
      },
      {
        title: '版权使用判断',
        prompt: '生成了一段改写文字，是否自动拥有原素材的全部使用许可？',
        explanation:
          '生成或改写不当然取得原作品授权；应确认输入与输出是否涉及受保护表达、许可范围及必要署名。',
      },
      {
        title: '识别偏见',
        prompt: '招聘筛选模型对同一岗位的女性简历评分更低，可能原因是什么？',
        explanation:
          '历史招聘数据中的不平等模式可能被模型学习，样本代表性也会影响结果；需要按群体评估并审查目标与数据。',
      },
      {
        title: '避免过度依赖',
        prompt: '使用生成工具后仍无法解释自己的解题步骤，应如何调整？',
        explanation:
          '先独立写出思路再请求提示和反例，逐项核对后自己重构答案；提交时如实说明使用方式。',
      },
      {
        title: '描述不确定性',
        prompt: '工具对开放性问题给出非常肯定但互相矛盾的答案，应如何处理？',
        explanation:
          '多次输出一致不构成事实证据；应要求给出假设和不确定部分，并查询权威资料，无法确认就明确保留结论。',
      },
      {
        title: '材料最小化',
        prompt:
          '请工具分析一份含姓名、班级、成绩和评语的表格，应怎样提供数据？',
        explanation:
          '删除直接标识信息，用编号替代并只保留分析所需字段；同时确认所用工具允许处理这类数据及保存规则。',
      },
      {
        title: '区分辅助与代答',
        prompt: '课堂练习要求独立完成，工具可用来做什么并怎样记录？',
        explanation:
          '可在自己尝试后用于解释概念、生成自测题或检查表达，不直接提交生成答案；按规则记录使用目的和完成过程。',
      },
      {
        title: '交叉核验来源',
        prompt: '两个互相引用的网页都支持同一说法，是否已经完成独立核验？',
        explanation:
          '互相引用可能共享同一个未经确认来源，不算独立证据；应寻找原始文件、权威机构或多个真正独立来源。',
      },
      {
        title: '布置可验证提示',
        prompt: '要求模型输出表时，如何减少格式错误并便于人工检查？',
        explanation:
          '说明每列名称、单位和允许取值，要求缺数据标为未知并附计算规则；输出后抽样核对行列与总数。',
      },
      {
        title: '公开说明使用',
        prompt: '提交项目时怎样诚实说明生成工具的帮助？',
        explanation:
          '记录使用的工具、用途、关键提示、采纳部分及自行修改和核验过程；不把生成内容声称为完全独立完成。',
      },
      {
        title: '制定课堂规则',
        prompt: '为一次探究活动写出允许、禁止和需要标注的三类使用规则。',
        explanation:
          '允许用于提问、比较解释和检查语言，禁止输入隐私或用输出替代核心论证；关键辅助过程需标注并接受口头说明。',
      },
    ],
  },
];
