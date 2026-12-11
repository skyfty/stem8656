import * as Blockly from 'blockly';
import 'blockly/blocks';
import * as zhHans from 'blockly/msg/zh-hans';
import { Order, pythonGenerator } from 'blockly/python';

Blockly.setLocale(zhHans as unknown as Record<string, string>);

const colour = (value: string) => ({
  shadow: { fields: { COLOUR: value }, type: 'colour_picker' },
});
const number = (value: number) => ({
  shadow: { fields: { NUM: value }, type: 'math_number' },
});
const text = (value: string) => ({
  shadow: { fields: { TEXT: value }, type: 'text' },
});
const blockValue = (type: string) => ({ block: { type } });
const boolean = (value: 'FALSE' | 'TRUE' = 'TRUE') => ({
  shadow: { fields: { BOOL: value }, type: 'logic_boolean' },
});

const customBlocks = [
  {
    colour: 56,
    message0: '注释 %1',
    args0: [
      {
        name: 'TEXT',
        text: '注释内容',
        type: 'field_input',
      },
    ],
    tooltip: '在生成的 Python 代码中添加一行注释',
    type: 'event_comment',
  },
  {
    colour: 210,
    message0: '断言 %1 %2',
    args0: [
      {
        check: 'Boolean',
        name: 'CONDITION',
        type: 'input_value',
      },
      {
        name: 'EXPECT',
        options: [
          ['如果为真', 'TRUE'],
          ['如果为假', 'FALSE'],
        ],
        type: 'field_dropdown',
      },
    ],
    inputsInline: true,
    previousStatement: null,
    nextStatement: null,
    tooltip: '检查条件是否成立，不成立时中断程序',
    type: 'python_assert',
  },
  {
    colour: 20,
    output: 'Colour',
    message0: '颜色 %1',
    args0: [{ name: 'COLOUR', type: 'field_colour', colour: '#22c55e' }],
    tooltip: '选择一个颜色',
    type: 'colour_picker',
  },
  {
    colour: 20,
    output: 'Colour',
    message0: '随机颜色',
    tooltip: '生成随机颜色',
    type: 'colour_random',
  },
  {
    colour: 20,
    output: 'Colour',
    message0: '颜色 红色 %1 绿色 %2 蓝色 %3',
    args0: [
      { check: 'Number', name: 'RED', type: 'input_value' },
      { check: 'Number', name: 'GREEN', type: 'input_value' },
      { check: 'Number', name: 'BLUE', type: 'input_value' },
    ],
    inputsInline: true,
    tooltip: '使用 0 到 100 的红色、绿色和蓝色数值生成颜色',
    type: 'colour_rgb',
  },
  {
    colour: 20,
    output: 'Colour',
    message0: '混合 颜色1 %1 颜色2 %2 比例 %3',
    args0: [
      { check: 'Colour', name: 'COLOUR1', type: 'input_value' },
      { check: 'Colour', name: 'COLOUR2', type: 'input_value' },
      { check: 'Number', name: 'RATIO', type: 'input_value' },
    ],
    inputsInline: true,
    tooltip: '按照 0 到 1 的比例混合两个颜色',
    type: 'colour_blend',
  },
  {
    colour: 160,
    message0: '移动 %1 %2',
    args0: [
      {
        name: 'DIR',
        options: [
          ['向前', 'forward'],
          ['向后', 'backward'],
        ],
        type: 'field_dropdown',
      },
      { check: 'Number', name: 'VALUE', type: 'input_value' },
    ],
    inputsInline: true,
    previousStatement: null,
    nextStatement: null,
    tooltip: '让海龟向前或向后移动',
    type: 'draw_move',
  },
  {
    colour: 160,
    message0: '向 %1 转 %2',
    args0: [
      {
        name: 'DIR',
        options: [
          ['右转 ↻', 'right'],
          ['左转 ↺', 'left'],
        ],
        type: 'field_dropdown',
      },
      { check: 'Number', name: 'VALUE', type: 'input_value' },
    ],
    inputsInline: true,
    previousStatement: null,
    nextStatement: null,
    tooltip: '旋转海龟',
    type: 'draw_turn',
  },
  {
    colour: 160,
    message0: '形状 %1',
    args0: [
      {
        name: 'SHAPE',
        options: [
          ['海龟', 'turtle'],
          ['圆形', 'circle'],
          ['经典箭头', 'classic'],
          ['方形', 'square'],
          ['三角形', 'triangle'],
        ],
        type: 'field_dropdown',
      },
    ],
    previousStatement: null,
    nextStatement: null,
    tooltip: '设置海龟形状',
    type: 'draw_shape',
  },
  {
    colour: 160,
    message0: '%1 笔',
    args0: [
      {
        name: 'PEN',
        options: [
          ['拿起', 'penup'],
          ['落下', 'pendown'],
        ],
        type: 'field_dropdown',
      },
    ],
    previousStatement: null,
    nextStatement: null,
    tooltip: '抬起或放下画笔',
    type: 'draw_pen',
  },
  {
    colour: 160,
    message0: '设置画笔颜色和填充颜色 %1',
    args0: [{ check: 'Colour', name: 'COLOR', type: 'input_value' }],
    inputsInline: true,
    previousStatement: null,
    nextStatement: null,
    tooltip: '设置海龟画笔颜色和填充颜色',
    type: 'draw_color',
  },
  {
    colour: 160,
    message0: '写 %1 文字大小: %2',
    args0: [
      { name: 'STRING', type: 'input_value' },
      {
        min: 1,
        name: 'FONTSIZE',
        precision: 1,
        type: 'field_number',
        value: 14,
      },
    ],
    inputsInline: true,
    previousStatement: null,
    nextStatement: null,
    tooltip: '在海龟当前位置写文字',
    type: 'draw_write',
  },
  {
    colour: 160,
    message0: '画圆 %1',
    args0: [{ check: 'Number', name: 'VALUE', type: 'input_value' }],
    inputsInline: true,
    previousStatement: null,
    nextStatement: null,
    tooltip: '以给定半径画圆',
    type: 'draw_circle',
  },
  {
    colour: 160,
    message0: '印章',
    previousStatement: null,
    nextStatement: null,
    tooltip: '在当前位置留下一个海龟印章',
    type: 'draw_stamp',
  },
  {
    colour: 160,
    message0: '开始填充颜色',
    previousStatement: null,
    nextStatement: null,
    tooltip: '开始填充图形',
    type: 'begin_fill',
  },
  {
    colour: 160,
    message0: '结束填充颜色',
    previousStatement: null,
    nextStatement: null,
    tooltip: '结束填充图形',
    type: 'end_fill',
  },
  {
    colour: 160,
    message0: '前往 x %1 , y %2',
    args0: [
      { check: 'Number', name: 'X', type: 'input_value' },
      { check: 'Number', name: 'Y', type: 'input_value' },
    ],
    inputsInline: true,
    previousStatement: null,
    nextStatement: null,
    tooltip: '移动到指定坐标',
    type: 'goto',
  },
  {
    colour: 160,
    message0: '设置画笔速度 %1',
    args0: [{ check: 'Number', name: 'VALUE', type: 'input_value' }],
    inputsInline: true,
    previousStatement: null,
    nextStatement: null,
    tooltip: '设置海龟移动速度',
    type: 'draw_speed',
  },
  {
    colour: 160,
    message0: '返回海龟当前的坐标 (x, y)',
    output: null,
    tooltip: '读取海龟当前坐标',
    type: 'draw_pos',
  },
  {
    colour: 160,
    message0: '绘制正 %1 边形: 外接圆半径 %2',
    args0: [
      {
        min: 3,
        name: 'BORDERNUM',
        precision: 1,
        type: 'field_number',
        value: 3,
      },
      {
        min: 1,
        name: 'RADIUS',
        precision: 1,
        type: 'field_number',
        value: 5,
      },
    ],
    previousStatement: null,
    nextStatement: null,
    tooltip: '使用外接圆半径绘制正多边形',
    type: 'draw_polygon',
  },
  {
    colour: 160,
    message0: '设置背景颜色 %1',
    args0: [{ name: 'COLOUR', type: 'field_colour', colour: '#ffffff' }],
    previousStatement: null,
    nextStatement: null,
    tooltip: '设置海龟画布背景颜色',
    type: 'draw_bgcolor',
  },
];

Blockly.common.defineBlocksWithJsonArray(customBlocks);

function turtleDefinition() {
  (
    pythonGenerator as typeof pythonGenerator & {
      definitions_: Record<string, string>;
    }
  ).definitions_.import_turtle =
    'import turtle\nt = turtle.Turtle()';
}

pythonGenerator.forBlock.event_comment = (block) =>
  `# ${block.getFieldValue('TEXT') ?? '注释内容'}\n`;

pythonGenerator.forBlock.python_assert = (block) => {
  const condition =
    pythonGenerator.valueToCode(
      block,
      'CONDITION',
      Order.NONE,
    ) || 'True';
  return block.getFieldValue('EXPECT') === 'FALSE'
    ? `assert not (${condition})\n`
    : `assert ${condition}\n`;
};

pythonGenerator.forBlock.colour_picker = (block) => [
  `'${block.getFieldValue('COLOUR') ?? '#000000'}'`,
  Order.ATOMIC,
];

pythonGenerator.forBlock.colour_random = () => {
  (
    pythonGenerator as typeof pythonGenerator & {
      definitions_: Record<string, string>;
    }
  ).definitions_.import_random = 'import random';
  return [
    `"#%06x" % random.randint(0, 0xFFFFFF)`,
    Order.FUNCTION_CALL,
  ];
};

pythonGenerator.forBlock.colour_rgb = (block) => {
  const red =
    pythonGenerator.valueToCode(block, 'RED', Order.NONE) ||
    '0';
  const green =
    pythonGenerator.valueToCode(block, 'GREEN', Order.NONE) ||
    '0';
  const blue =
    pythonGenerator.valueToCode(block, 'BLUE', Order.NONE) ||
    '0';
  return [
    `"#%02x%02x%02x" % (round(${red} * 2.55), round(${green} * 2.55), round(${blue} * 2.55))`,
    Order.NONE,
  ];
};

pythonGenerator.forBlock.colour_blend = (block) => {
  const blendFunction = pythonGenerator.provideFunction_(
    'stem86_blend_color',
    [
    'def stem86_blend_color(color1, color2, ratio):',
    '    def channels(value):',
    "        value = str(value).lstrip('#')",
    '        return tuple(int(value[i:i + 2], 16) for i in (0, 2, 4))',
    '    ratio = max(0, min(1, ratio))',
    '    a = channels(color1)',
    '    b = channels(color2)',
    '    mixed = [round(x * (1 - ratio) + y * ratio) for x, y in zip(a, b)]',
    '    return "#%02x%02x%02x" % tuple(mixed)',
    ],
  );
  const colour1 =
    pythonGenerator.valueToCode(
      block,
      'COLOUR1',
      Order.NONE,
    ) || "'#ff0000'";
  const colour2 =
    pythonGenerator.valueToCode(
      block,
      'COLOUR2',
      Order.NONE,
    ) || "'#0000ff'";
  const ratio =
    pythonGenerator.valueToCode(block, 'RATIO', Order.NONE) ||
    '0.5';
  return [
    `${blendFunction}(${colour1}, ${colour2}, ${ratio})`,
    Order.FUNCTION_CALL,
  ];
};

pythonGenerator.forBlock.draw_move = (block) => {
  turtleDefinition();
  const value =
    pythonGenerator.valueToCode(block, 'VALUE', Order.NONE) ||
    '0';
  return `t.${block.getFieldValue('DIR')}(${value})\n`;
};

pythonGenerator.forBlock.draw_turn = (block) => {
  turtleDefinition();
  const value =
    pythonGenerator.valueToCode(block, 'VALUE', Order.NONE) ||
    '0';
  return `t.${block.getFieldValue('DIR')}(${value})\n`;
};

pythonGenerator.forBlock.draw_shape = (block) => {
  turtleDefinition();
  return `t.shape("${block.getFieldValue('SHAPE')}")\n`;
};

pythonGenerator.forBlock.draw_pen = (block) => {
  turtleDefinition();
  return `t.${block.getFieldValue('PEN')}()\n`;
};

pythonGenerator.forBlock.draw_color = (block) => {
  turtleDefinition();
  const value =
    pythonGenerator.valueToCode(block, 'COLOR', Order.NONE) ||
    "'#ffffff'";
  return `t.color(${value})\n`;
};

pythonGenerator.forBlock.draw_write = (block) => {
  turtleDefinition();
  const value =
    pythonGenerator.valueToCode(block, 'STRING', Order.NONE) ||
    "''";
  return `t.write(${value}, None, None, "${block.getFieldValue('FONTSIZE') ?? 14}pt normal")\n`;
};

pythonGenerator.forBlock.draw_circle = (block) => {
  turtleDefinition();
  const value =
    pythonGenerator.valueToCode(block, 'VALUE', Order.NONE) ||
    '50';
  return `t.circle(${value})\n`;
};

pythonGenerator.forBlock.draw_stamp = () => {
  turtleDefinition();
  return 't.stamp()\n';
};

pythonGenerator.forBlock.begin_fill = () => {
  turtleDefinition();
  return 't.begin_fill()\n';
};

pythonGenerator.forBlock.end_fill = () => {
  turtleDefinition();
  return 't.end_fill()\n';
};

pythonGenerator.forBlock.goto = (block) => {
  turtleDefinition();
  const x =
    pythonGenerator.valueToCode(block, 'X', Order.NONE) || '0';
  const y =
    pythonGenerator.valueToCode(block, 'Y', Order.NONE) || '0';
  return `t.goto(${x}, ${y})\n`;
};

pythonGenerator.forBlock.draw_speed = (block) => {
  turtleDefinition();
  const value =
    pythonGenerator.valueToCode(block, 'VALUE', Order.NONE) ||
    '6';
  return `t.speed(${value})\n`;
};

pythonGenerator.forBlock.draw_pos = () => {
  turtleDefinition();
  return ['t.pos()', Order.ATOMIC];
};

pythonGenerator.forBlock.draw_polygon = (block) => {
  turtleDefinition();
  const sides = Math.max(3, Number(block.getFieldValue('BORDERNUM') ?? 3));
  const radius = Math.max(1, Number(block.getFieldValue('RADIUS') ?? 5));
  return `t.circle(${radius}, None, steps=${sides})\n`;
};

pythonGenerator.forBlock.draw_bgcolor = (block) => {
  turtleDefinition();
  return `turtle.Screen().bgcolor("${block.getFieldValue('COLOUR') ?? '#ffffff'}")\n`;
};

const block = (type: string, extra: Record<string, unknown> = {}) => ({
  kind: 'block',
  type,
  ...extra,
});

export const pythonToolbox = {
  kind: 'categoryToolbox',
  contents: [
    {
      kind: 'category',
      name: '事件',
      colour: '56',
      contents: [block('event_comment')],
    },
    {
      kind: 'category',
      name: '逻辑',
      colour: '210',
      contents: [
        block('controls_if'),
        block('logic_compare', {
          fields: { OP: 'EQ' },
          inputs: { A: number(0), B: number(0) },
        }),
        block('logic_operation', {
          fields: { OP: 'AND' },
          inputs: { A: boolean(), B: boolean() },
        }),
        block('logic_negate', { inputs: { BOOL: boolean() } }),
        block('logic_boolean', { fields: { BOOL: 'TRUE' } }),
        block('logic_null'),
        block('python_assert', { inputs: { CONDITION: boolean() } }),
      ],
    },
    {
      kind: 'category',
      name: '循环',
      colour: '120',
      contents: [
        block('controls_repeat', {
          fields: { TIMES: 10 },
        }),
        block('controls_whileUntil', { fields: { MODE: 'WHILE' } }),
        block('controls_for', {
          fields: { VAR: 'i' },
          inputs: { FROM: number(1), TO: number(10), BY: number(1) },
        }),
        block('controls_forEach', { fields: { VAR: 'j' } }),
        block('controls_flow_statements', { fields: { FLOW: 'BREAK' } }),
      ],
    },
    {
      kind: 'category',
      name: '数学',
      colour: '230',
      contents: [
        block('math_number', { fields: { NUM: 0 } }),
        block('math_arithmetic', {
          fields: { OP: 'ADD' },
          inputs: { A: number(1), B: number(1) },
        }),
        block('math_single', { fields: { OP: 'ROOT' }, inputs: { NUM: number(9) } }),
        block('math_trig', { fields: { OP: 'SIN' }, inputs: { NUM: number(45) } }),
        block('math_constant', { fields: { CONSTANT: 'PI' } }),
        block('math_number_property', {
          fields: { PROPERTY: 'EVEN' },
          inputs: { NUMBER_TO_CHECK: number(0) },
        }),
        block('math_round', { fields: { OP: 'ROUND' }, inputs: { NUM: number(3.1) } }),
        block('math_on_list', {
          fields: { OP: 'SUM' },
          inputs: { LIST: blockValue('lists_create_empty') },
        }),
        block('math_modulo', {
          inputs: { DIVIDEND: number(64), DIVISOR: number(10) },
        }),
        block('math_constrain', {
          inputs: { LOW: number(1), HIGH: number(100), VALUE: number(50) },
        }),
        block('math_random_int', {
          inputs: { FROM: number(1), TO: number(100) },
        }),
        block('math_random_float'),
      ],
    },
    {
      kind: 'category',
      name: '文本',
      colour: '160',
      contents: [
        block('text', { fields: { TEXT: '' } }),
        block('text_append', { fields: { VAR: 'item' }, inputs: { TEXT: text('') } }),
        block('text_length', { inputs: { VALUE: text('abc') } }),
        block('text_isEmpty', { inputs: { VALUE: text('') } }),
        block('text_indexOf', {
          fields: { END: 'FIRST' },
          inputs: { FIND: text('text'), VALUE: text('abc') },
        }),
        block('text_charAt', {
          fields: { WHERE: 'FROM_START' },
          inputs: { VALUE: text('abc') },
        }),
        block('text_getSubstring', { inputs: { STRING: text('abc') } }),
        block('text_changeCase', {
          fields: { CASE: 'UPPERCASE' },
          inputs: { TEXT: text('abc') },
        }),
        block('text_trim', {
          fields: { MODE: 'BOTH' },
          inputs: { TEXT: text('abc') },
        }),
        block('text_print', { inputs: { TEXT: text('Hello Python') } }),
        block('text_prompt_ext', { fields: { TYPE: 'TEXT' } }),
      ],
    },
    {
      kind: 'category',
      name: '列表',
      colour: '260',
      contents: [
        block('lists_create_empty'),
        block('lists_create_with', {
          extraState: { itemCount: 2 },
          inputs: { ADD0: number(1), ADD1: number(2) },
        }),
        block('lists_repeat', { inputs: { ITEM: number(5), NUM: number(5) } }),
        block('lists_length', {
          inputs: { VALUE: blockValue('lists_create_empty') },
        }),
        block('lists_isEmpty', {
          inputs: { VALUE: blockValue('lists_create_empty') },
        }),
        block('lists_indexOf', {
          fields: { END: 'FIRST' },
          inputs: { VALUE: blockValue('lists_create_empty') },
        }),
        block('lists_getIndex', {
          fields: { MODE: 'GET', WHERE: 'FROM_START' },
          inputs: { VALUE: blockValue('lists_create_empty') },
        }),
        block('lists_setIndex', {
          fields: { MODE: 'SET', WHERE: 'FROM_START' },
          inputs: { LIST: blockValue('lists_create_empty') },
        }),
        block('lists_getSublist', {
          fields: { WHERE1: 'FROM_START', WHERE2: 'FROM_START' },
          inputs: { LIST: blockValue('lists_create_empty') },
        }),
        block('lists_split', {
          fields: { MODE: 'SPLIT' },
          inputs: { INPUT: text('a,b,c'), DELIM: text(',') },
        }),
        block('lists_sort', {
          fields: { DIRECTION: '1', TYPE: 'NUMERIC' },
          inputs: { LIST: blockValue('lists_create_empty') },
        }),
      ],
    },
    {
      kind: 'category',
      name: '颜色',
      colour: '20',
      contents: [
        block('colour_random'),
        block('colour_rgb', {
          inputs: { RED: number(100), GREEN: number(50), BLUE: number(0) },
        }),
        block('colour_blend', {
          inputs: {
            COLOUR1: colour('#ff0000'),
            COLOUR2: colour('#0000ff'),
            RATIO: number(0.5),
          },
        }),
      ],
    },
    {
      kind: 'category',
      name: '变量',
      colour: '330',
      custom: 'VARIABLE',
    },
    {
      kind: 'category',
      name: '函数',
      colour: '290',
      custom: 'PROCEDURE',
    },
    {
      kind: 'category',
      name: '海龟库',
      colour: '160',
      contents: [
        block('draw_move', { inputs: { VALUE: number(10) } }),
        block('draw_turn', { inputs: { VALUE: number(90) } }),
        block('draw_shape'),
        block('draw_pen'),
        block('draw_color', { inputs: { COLOR: colour('#22c55e') } }),
        block('draw_write', {
          fields: { FONTSIZE: 14 },
          inputs: { STRING: text('Hello') },
        }),
        block('draw_circle', { inputs: { VALUE: number(50) } }),
        block('draw_stamp'),
        block('begin_fill'),
        block('end_fill'),
        block('goto', { inputs: { X: number(0), Y: number(0) } }),
        block('draw_speed', { inputs: { VALUE: number(6) } }),
        block('draw_pos'),
        block('draw_polygon', { fields: { BORDERNUM: 3, RADIUS: 5 } }),
        block('draw_bgcolor', { fields: { COLOUR: '#ffffff' } }),
      ],
    },
  ],
} as Blockly.utils.toolbox.ToolboxDefinition;
