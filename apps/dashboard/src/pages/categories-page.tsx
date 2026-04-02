import { useEffect, useState } from 'react';
import { ArchiveRestore, PlusCircle } from 'lucide-react';
import { api } from '../lib/api';
import type { Category } from '../types';

type CategoryFormState = {
  id?: string;
  title: string;
  slug: string;
  description: string;
  icon: string;
  color: string;
  order: number;
  isActive: boolean;
};

const initialCategory: CategoryFormState = {
  title: '',
  slug: '',
  description: '',
  icon: 'Shield',
  color: '#345c3c',
  order: 1,
  isActive: true,
};

export function CategoriesPage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [form, setForm] = useState<CategoryFormState>(initialCategory);

  const loadCategories = async () => {
    const response = await api.get<Category[]>('/admin/categories');
    setCategories(response.data);
  };

  useEffect(() => {
    let isMounted = true;

    void api.get<Category[]>('/admin/categories').then((response) => {
      if (isMounted) {
        setCategories(response.data);
      }
    });

    return () => {
      isMounted = false;
    };
  }, []);

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (form.id) {
      await api.patch(`/admin/categories/${form.id}`, form);
    } else {
      await api.post('/admin/categories', form);
    }
    setForm(initialCategory);
    await loadCategories();
  };

  return (
    <div className="page-stack">
      <section className="page-head">
        <div>
          <div className="section-kicker">دسته‌بندی‌ها</div>
          <h1>مدیریت دسته‌بندی روایت‌ها</h1>
          <p>ساختار موضوعی آرشیو را از این بخش و بدون تغییر کد کنترل کنید.</p>
        </div>
      </section>

      <section className="content-grid">
        <article className="panel">
          <div className="panel-head">
            <div>
              <div className="section-kicker">ثبت یا ویرایش</div>
              <h2>{form.id ? 'ویرایش دسته‌بندی' : 'افزودن دسته‌بندی جدید'}</h2>
            </div>
          </div>

          <form className="stack-form" onSubmit={submit}>
            <label className="field">
              <span>عنوان</span>
              <input
                value={form.title}
                onChange={(event) => setForm({ ...form, title: event.target.value })}
              />
            </label>
            <label className="field">
              <span>شناسه انگلیسی (slug)</span>
              <input
                value={form.slug}
                onChange={(event) => setForm({ ...form, slug: event.target.value })}
              />
            </label>
            <label className="field">
              <span>توضیح</span>
              <textarea
                rows={4}
                value={form.description}
                onChange={(event) => setForm({ ...form, description: event.target.value })}
              />
            </label>
            <div className="two-column-form">
              <label className="field">
                <span>آیکن</span>
                <input
                  value={form.icon}
                  onChange={(event) => setForm({ ...form, icon: event.target.value })}
                />
              </label>
              <label className="field">
                <span>رنگ</span>
                <input
                  value={form.color}
                  onChange={(event) => setForm({ ...form, color: event.target.value })}
                />
              </label>
            </div>
            <div className="two-column-form">
              <label className="field">
                <span>ترتیب نمایش</span>
                <input
                  type="number"
                  value={form.order}
                  onChange={(event) => setForm({ ...form, order: Number(event.target.value) })}
                />
              </label>
              <label className="toggle-field">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(event) => setForm({ ...form, isActive: event.target.checked })}
                />
                <span>فعال باشد</span>
              </label>
            </div>

            <div className="button-row">
              <button className="primary-button" type="submit">
                <PlusCircle size={16} />
                {form.id ? 'ذخیره تغییرات' : 'ایجاد دسته‌بندی'}
              </button>
              <button
                className="ghost-button"
                type="button"
                onClick={() => setForm(initialCategory)}
              >
                پاک کردن فرم
              </button>
            </div>
          </form>
        </article>

        <article className="panel">
          <div className="panel-head">
            <div>
              <div className="section-kicker">فهرست فعال</div>
              <h2>دسته‌های فعلی آرشیو</h2>
            </div>
          </div>

          <div className="list-stack">
            {categories.map((category) => (
              <button
                key={category.id}
                className="list-card"
                onClick={() =>
                  setForm({
                    id: category.id,
                    title: category.title,
                    slug: category.slug,
                    description: category.description ?? '',
                    icon: category.icon ?? 'Shield',
                    color: category.color ?? '#345c3c',
                    order: category.order,
                    isActive: category.isActive,
                  })
                }
                type="button"
              >
                <div className="pill" style={{ background: category.color ?? '#345c3c' }}>
                  <ArchiveRestore size={14} />
                  <span>{category.title}</span>
                </div>
                <p>{category.description ?? 'بدون توضیح'}</p>
              </button>
            ))}
          </div>
        </article>
      </section>
    </div>
  );
}
