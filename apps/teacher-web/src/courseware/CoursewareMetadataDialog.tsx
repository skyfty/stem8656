import {
  type CoursewareDetail,
  coursewareExamCategories,
  coursewareSubjects,
  type CoursewareType,
  coursewareTypes,
  patch,
  post,
} from '@stem86/platform-shared';
import { useMutation } from '@tanstack/react-query';
import Color from '@tiptap/extension-color';
import Image from '@tiptap/extension-image';
import Link from '@tiptap/extension-link';
import Table from '@tiptap/extension-table';
import TableCell from '@tiptap/extension-table-cell';
import TableHeader from '@tiptap/extension-table-header';
import TableRow from '@tiptap/extension-table-row';
import TextAlign from '@tiptap/extension-text-align';
import TextStyle from '@tiptap/extension-text-style';
import Underline from '@tiptap/extension-underline';
import { EditorContent, type Editor, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListOrdered,
  Redo2,
  Strikethrough,
  Table2,
  Trash2,
  Underline as UnderlineIcon,
  Undo2,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { uploadMultipart } from './upload';

import './courseware.css';

interface CoursewareForm {
  courseType: CoursewareType;
  description: string;
  examCategory: string;
  level: string;
  subject: string;
  tags: string;
  title: string;
  visibility: 'ORG' | 'PLATFORM' | 'PRIVATE';
}

interface SaveResult {
  id: string;
  title: string;
}

function ToolbarButton({
  active = false,
  children,
  disabled = false,
  label,
  onClick,
}: {
  active?: boolean;
  children: React.ReactNode;
  disabled?: boolean;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      aria-label={label}
      className={active ? 'is-active' : ''}
      disabled={disabled}
      onClick={onClick}
      title={label}
      type="button"
    >
      {children}
    </button>
  );
}

function RichTextToolbar({ editor }: { editor: Editor }) {
  const imageInput = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');

  function promptForLink() {
    const previous = editor.getAttributes('link').href as string | undefined;
    const href = window.prompt('请输入链接地址', previous ?? 'https://');
    if (href === null) return;
    if (!href.trim()) {
      editor.chain().focus().extendMarkRange('link').unsetLink().run();
      return;
    }
    editor
      .chain()
      .focus()
      .extendMarkRange('link')
      .setLink({ href: href.trim() })
      .run();
  }

  async function uploadImage(file: File) {
    setUploadError('');
    if (
      !['image/gif', 'image/jpeg', 'image/png', 'image/webp'].includes(
        file.type,
      )
    ) {
      setUploadError('仅支持 JPG、PNG、GIF、WebP 图片');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setUploadError('图片不能超过 10 MB');
      return;
    }
    setUploading(true);
    try {
      const result = await uploadMultipart<{ fileId: string; url: string }>(
        '/teacher/courseware-detail-images',
        file,
      );
      editor
        .chain()
        .focus()
        .setImage({ alt: file.name, src: result.url })
        .run();
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : '图片上传失败');
    } finally {
      setUploading(false);
    }
  }

  const headingLevel = editor.isActive('heading', { level: 1 })
    ? '1'
    : editor.isActive('heading', { level: 2 })
      ? '2'
      : editor.isActive('heading', { level: 3 })
        ? '3'
        : 'paragraph';

  return (
    <div className="courseware-rich-toolbar">
      <div className="courseware-rich-toolbar-row">
        <select
          aria-label="文字样式"
          onChange={(event) => {
            const value = event.target.value;
            if (value === 'paragraph') {
              editor.chain().focus().setParagraph().run();
            } else {
              editor
                .chain()
                .focus()
                .toggleHeading({
                  level: Number(value) as 1 | 2 | 3,
                })
                .run();
            }
          }}
          value={headingLevel}
        >
          <option value="paragraph">正文</option>
          <option value="1">标题 1</option>
          <option value="2">标题 2</option>
          <option value="3">标题 3</option>
        </select>
        <ToolbarButton
          active={editor.isActive('bold')}
          label="粗体"
          onClick={() => editor.chain().focus().toggleBold().run()}
        >
          <Bold size={16} />
        </ToolbarButton>
        <ToolbarButton
          active={editor.isActive('italic')}
          label="斜体"
          onClick={() => editor.chain().focus().toggleItalic().run()}
        >
          <Italic size={16} />
        </ToolbarButton>
        <ToolbarButton
          active={editor.isActive('underline')}
          label="下划线"
          onClick={() => editor.chain().focus().toggleUnderline().run()}
        >
          <UnderlineIcon size={16} />
        </ToolbarButton>
        <ToolbarButton
          active={editor.isActive('strike')}
          label="删除线"
          onClick={() => editor.chain().focus().toggleStrike().run()}
        >
          <Strikethrough size={16} />
        </ToolbarButton>
        <label className="courseware-color-control" title="文字颜色">
          <span>A</span>
          <input
            aria-label="文字颜色"
            onChange={(event) =>
              editor.chain().focus().setColor(event.target.value).run()
            }
            type="color"
          />
        </label>
        <ToolbarButton
          label="清除文字颜色"
          onClick={() => editor.chain().focus().unsetColor().run()}
        >
          <span className="courseware-toolbar-text">无色</span>
        </ToolbarButton>
        <ToolbarButton
          active={editor.isActive('bulletList')}
          label="无序列表"
          onClick={() => editor.chain().focus().toggleBulletList().run()}
        >
          <List size={16} />
        </ToolbarButton>
        <ToolbarButton
          active={editor.isActive('orderedList')}
          label="有序列表"
          onClick={() => editor.chain().focus().toggleOrderedList().run()}
        >
          <ListOrdered size={16} />
        </ToolbarButton>
      </div>
      <div className="courseware-rich-toolbar-row">
        <ToolbarButton
          active={editor.isActive({ textAlign: 'left' })}
          label="左对齐"
          onClick={() => editor.chain().focus().setTextAlign('left').run()}
        >
          <AlignLeft size={16} />
        </ToolbarButton>
        <ToolbarButton
          active={editor.isActive({ textAlign: 'center' })}
          label="居中"
          onClick={() => editor.chain().focus().setTextAlign('center').run()}
        >
          <AlignCenter size={16} />
        </ToolbarButton>
        <ToolbarButton
          active={editor.isActive({ textAlign: 'right' })}
          label="右对齐"
          onClick={() => editor.chain().focus().setTextAlign('right').run()}
        >
          <AlignRight size={16} />
        </ToolbarButton>
        <ToolbarButton
          active={editor.isActive('link')}
          label="添加链接"
          onClick={promptForLink}
        >
          <Link2 size={16} />
        </ToolbarButton>
        <ToolbarButton
          label="插入表格"
          onClick={() =>
            editor
              .chain()
              .focus()
              .insertTable({ cols: 3, rows: 3, withHeaderRow: true })
              .run()
          }
        >
          <Table2 size={16} />
        </ToolbarButton>
        <ToolbarButton
          disabled={uploading}
          label={uploading ? '正在上传图片' : '上传图片'}
          onClick={() => imageInput.current?.click()}
        >
          <ImagePlus size={16} />
        </ToolbarButton>
        <ToolbarButton
          disabled={!editor.can().chain().focus().undo().run()}
          label="撤销"
          onClick={() => editor.chain().focus().undo().run()}
        >
          <Undo2 size={16} />
        </ToolbarButton>
        <ToolbarButton
          disabled={!editor.can().chain().focus().redo().run()}
          label="重做"
          onClick={() => editor.chain().focus().redo().run()}
        >
          <Redo2 size={16} />
        </ToolbarButton>
        <input
          accept="image/gif,image/jpeg,image/png,image/webp"
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void uploadImage(file);
            event.target.value = '';
          }}
          ref={imageInput}
          type="file"
        />
      </div>
      {editor.isActive('table') && (
        <div className="courseware-rich-table-actions">
          <span>表格</span>
          <button
            onClick={() => editor.chain().focus().addRowAfter().run()}
            type="button"
          >
            行 +
          </button>
          <button
            onClick={() => editor.chain().focus().addColumnAfter().run()}
            type="button"
          >
            列 +
          </button>
          <button
            onClick={() => editor.chain().focus().deleteRow().run()}
            type="button"
          >
            删除行
          </button>
          <button
            onClick={() => editor.chain().focus().deleteColumn().run()}
            type="button"
          >
            删除列
          </button>
          <button
            onClick={() => editor.chain().focus().deleteTable().run()}
            type="button"
          >
            <Trash2 size={13} /> 删除表格
          </button>
        </div>
      )}
      {uploadError && <p className="courseware-rich-error">{uploadError}</p>}
    </div>
  );
}

function CoursewareDetailsEditor({
  onChange,
  value,
}: {
  onChange: (value: string) => void;
  value: string;
}) {
  const editor = useEditor({
    content: value,
    editorProps: {
      attributes: {
        class: 'courseware-rich-editor-content',
      },
    },
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
      }),
      Underline,
      TextStyle,
      Color,
      TextAlign.configure({ types: ['heading', 'paragraph'] }),
      Link.configure({
        autolink: true,
        defaultProtocol: 'https',
        HTMLAttributes: { rel: 'noopener noreferrer', target: '_blank' },
        linkOnPaste: true,
        openOnClick: false,
      }),
      Image.configure({ allowBase64: false }),
      Table.configure({ resizable: true }),
      TableRow,
      TableHeader,
      TableCell,
    ],
    onUpdate: ({ editor: current }) => onChange(current.getHTML()),
  });

  useEffect(() => {
    if (editor && value !== editor.getHTML()) {
      editor.commands.setContent(value, false);
    }
  }, [editor, value]);

  return (
    <div className="courseware-rich-editor">
      {editor && (
        <>
          <RichTextToolbar editor={editor} />
          <EditorContent editor={editor} />
        </>
      )}
    </div>
  );
}

export function CoursewareMetadataDialog({
  item,
  mode,
  onClose,
  onSaved,
}: {
  item?: CoursewareDetail;
  mode: 'create' | 'edit';
  onClose: () => void;
  onSaved: (result: SaveResult) => Promise<void> | void;
}) {
  const [form, setForm] = useState<CoursewareForm>({
    courseType: item?.courseType ?? 'SYSTEM_LESSON',
    description: item?.description ?? '',
    examCategory: item?.examCategory ?? '',
    level: item?.level ?? '基础',
    subject: item?.subject ?? coursewareSubjects[0],
    tags: item?.tags.join('、') ?? '',
    title: item?.title ?? '',
    visibility: item?.visibility ?? 'PRIVATE',
  });
  const [details, setDetails] = useState(item?.details ?? '');
  const save = useMutation({
    mutationFn: () => {
      const payload = {
        ...form,
        details,
        tags: form.tags
          .split(/[、,，]/)
          .map((value) => value.trim())
          .filter(Boolean),
      };
      return mode === 'create'
        ? post<SaveResult>('/teacher/coursewares', payload)
        : patch<SaveResult>(`/teacher/coursewares/${item?.id}`, payload);
    },
    onSuccess: async (result) => {
      await onSaved(result);
    },
  });

  return (
    <div
      className="courseware-dialog-backdrop"
      onMouseDown={() => {
        if (!save.isPending) onClose();
      }}
    >
      <section
        aria-labelledby="courseware-metadata-title"
        aria-modal="true"
        className="courseware-dialog courseware-metadata-dialog"
        onMouseDown={(event) => event.stopPropagation()}
        role="dialog"
      >
        <header>
          <div>
            <span className="eyebrow">
              {mode === 'create' ? 'CREATE COURSEWARE' : 'EDIT COURSEWARE'}
            </span>
            <h2 id="courseware-metadata-title">
              {mode === 'create' ? '新建课件' : '编辑课件信息'}
            </h2>
          </div>
          <button
            aria-label="关闭"
            disabled={save.isPending}
            onClick={onClose}
            type="button"
          >
            ×
          </button>
        </header>
        <form
          className="courseware-metadata-form"
          onSubmit={(event) => {
            event.preventDefault();
            save.mutate();
          }}
        >
          <div className="courseware-metadata-layout">
            <section className="courseware-metadata-fields">
              <div className="courseware-metadata-section-title">
                <strong>基础信息</strong>
                <span>名称、分类与摘要</span>
              </div>
              <label>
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
              <div className="courseware-metadata-pair">
                <label>
                  <span>类型</span>
                  <select
                    onChange={(event) =>
                      setForm({
                        ...form,
                        courseType: event.target.value as CoursewareType,
                      })
                    }
                    value={form.courseType}
                  >
                    {coursewareTypes.map((type) => (
                      <option key={type.value} value={type.value}>
                        {type.label}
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
                    {coursewareSubjects.map((subject) => (
                      <option key={subject}>{subject}</option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="courseware-metadata-pair">
                <label>
                  <span>考试/比赛</span>
                  <select
                    onChange={(event) =>
                      setForm({ ...form, examCategory: event.target.value })
                    }
                    value={form.examCategory}
                  >
                    <option value="">不适用</option>
                    {coursewareExamCategories.map((category) => (
                      <option key={category}>{category}</option>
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
              </div>
              <label>
                <span>标签</span>
                <input
                  onChange={(event) =>
                    setForm({ ...form, tags: event.target.value })
                  }
                  placeholder="用逗号或顿号分隔"
                  value={form.tags}
                />
              </label>
              {mode === 'create' && (
                <label>
                  <span>初始可见范围</span>
                  <select
                    onChange={(event) =>
                      setForm({
                        ...form,
                        visibility: event.target
                          .value as CoursewareForm['visibility'],
                      })
                    }
                    value={form.visibility}
                  >
                    <option value="PRIVATE">仅自己</option>
                    <option value="ORG">本机构</option>
                    <option value="PLATFORM">全平台公开</option>
                  </select>
                </label>
              )}
              <label className="courseware-metadata-description">
                <span>课件简介</span>
                <textarea
                  onChange={(event) =>
                    setForm({ ...form, description: event.target.value })
                  }
                  placeholder="用于课件卡片和详情页顶部的简短摘要。"
                  rows={5}
                  value={form.description}
                />
              </label>
            </section>
            <section className="courseware-metadata-details">
              <div className="courseware-metadata-section-title">
                <strong>课件详情</strong>
                <span>支持格式、表格、链接和图片</span>
              </div>
              <CoursewareDetailsEditor onChange={setDetails} value={details} />
            </section>
          </div>
          {save.error && (
            <p className="form-error" role="alert">
              {save.error instanceof Error ? save.error.message : '保存失败'}
            </p>
          )}
          <footer className="courseware-metadata-footer">
            <span>简介用于快速浏览，详情会完整展示给学生。</span>
            <div>
              <button
                className="soft-button"
                disabled={save.isPending}
                onClick={onClose}
                type="button"
              >
                取消
              </button>
              <button
                className="primary-button"
                disabled={save.isPending || !form.title.trim()}
                type="submit"
              >
                {save.isPending
                  ? '正在保存…'
                  : mode === 'create'
                    ? '创建课件'
                    : '保存修改'}
              </button>
            </div>
          </footer>
        </form>
      </section>
    </div>
  );
}
