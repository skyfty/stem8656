import type { CoursewareType, ResourceKind } from './types';

export const coursewareSubjects = [
  'Scratch',
  'Python',
  'C++',
  'AI',
  '计算思维',
  '科技素养',
  '积木',
  'EV3',
  'Arduino',
  'Micro:bit',
  'Spike',
  '玛塔',
  '其他',
] as const;

export const coursewareExamCategories = [
  '等级考试',
  'STEMA考试',
  '蓝桥杯大赛青少组',
  '信息学奥赛',
] as const;

export const coursewareTypes: Array<{
  label: string;
  value: CoursewareType;
}> = [
  { label: '系统教学', value: 'SYSTEM_LESSON' },
  { label: '考试真题', value: 'EXAM_PAPER' },
];

export const resourceKindLabels: Record<ResourceKind, string> = {
  AUDIO: '音频',
  DOCUMENT: '文档',
  IMAGE: '图片',
  LINK: '外链',
  VIDEO: '视频',
};
