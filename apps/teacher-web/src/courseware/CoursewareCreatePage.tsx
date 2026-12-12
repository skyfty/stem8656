import {
  coursewareExamCategories,
  coursewareSubjects,
  coursewareTypes,
  post,
} from '@stem86/platform-shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Plus } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import './courseware.css';

export function CoursewareCreatePage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    courseType: 'SYSTEM_LESSON',
    description: '',
    examCategory: '',
    level: '基础',
    subject: 'Scratch',
    tags: '',
    title: '',
    visibility: 'PRIVATE',
  });
  const create = useMutation({
    mutationFn: () =>
      post<{ id: string }>('/teacher/coursewares', {
        ...form,
        tags: form.tags
          .split(/[，,]/)
          .map((item) => item.trim())
          .filter(Boolean),
      }),
    onSuccess: async (result) => {
      await queryClient.invalidateQueries({ queryKey: ['coursewares'] });
      navigate(`/resources/${result.id}`);
    },
  });
  return (
    <div className="courseware-page courseware-form-page">
      <button
        className="back-link"
        onClick={() => navigate('/resources/mine')}
        type="button"
      >
        <ArrowLeft size={16} /> 返回我的课件
      </button>
      <form
        className="courseware-form-card"
        onSubmit={(event) => {
          event.preventDefault();
          create.mutate();
        }}
      >
        <label className="full-field">
          <span>课件名称</span>
          <input
            autoFocus
            onChange={(event) =>
              setForm({ ...form, title: event.target.value })
            }
            placeholder="例如：Scratch 算法进阶课"
            required
            value={form.title}
          />
        </label>
        <div className="courseware-form-grid">
          <label>
            <span>类型</span>
            <select
              onChange={(event) =>
                setForm({ ...form, courseType: event.target.value })
              }
              value={form.courseType}
            >
              {coursewareTypes.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>科目</span>
            <select
              onChange={(event) =>
                setForm({ ...form, subject: event.target.value })
              }
              value={form.subject}
            >
              {coursewareSubjects.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </label>
          <label>
            <span>考试/比赛</span>
            <select
              onChange={(event) =>
                setForm({ ...form, examCategory: event.target.value })
              }
              value={form.examCategory}
            >
              <option value="">不适用</option>
              {coursewareExamCategories.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </label>
          <label>
            <span>级别</span>
            <input
              onChange={(event) =>
                setForm({ ...form, level: event.target.value })
              }
              value={form.level}
            />
          </label>
          <label>
            <span>标签</span>
            <input
              onChange={(event) =>
                setForm({ ...form, tags: event.target.value })
              }
              placeholder="用逗号分隔"
              value={form.tags}
            />
          </label>
          <label>
            <span>初始可见范围</span>
            <select
              onChange={(event) =>
                setForm({ ...form, visibility: event.target.value })
              }
              value={form.visibility}
            >
              <option value="PRIVATE">仅自己</option>
              <option value="ORG">本机构</option>
              <option value="PLATFORM">全平台公开</option>
            </select>
          </label>
        </div>
        <label className="full-field">
          <span>课件简介</span>
          <textarea
            onChange={(event) =>
              setForm({ ...form, description: event.target.value })
            }
            placeholder="介绍适用对象、课程目标和主要内容。"
            rows={5}
            value={form.description}
          />
        </label>
        {create.error && <p className="form-error">{create.error.message}</p>}
        <button
          className="primary-button"
          disabled={!form.title.trim() || create.isPending}
          type="submit"
        >
          <Plus size={17} />
          {create.isPending ? '正在创建…' : '创建并编辑目录'}
        </button>
      </form>
    </div>
  );
}
