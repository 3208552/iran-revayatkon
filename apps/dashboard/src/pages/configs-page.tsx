import { useEffect, useMemo, useState } from 'react';
import { Save } from 'lucide-react';
import { api } from '../lib/api';
import { hasPermission, useAuthStore } from '../store/auth';
import { PERMISSION_KEYS, type ConfigEntry } from '../types';

type EditableConfig = ConfigEntry & {
  serializedValue: string;
};

type GroupedConfigsResponse = Record<string, ConfigEntry[]>;

const groupLabels: Record<string, string> = {
  bot: 'تنظیمات بات',
  public_site: 'تنظیمات سایت عمومی',
  dashboard: 'تنظیمات داشبورد',
  system: 'تنظیمات سیستمی',
};

function stringifyConfigValue(value: unknown) {
  return typeof value === 'string' ? value : JSON.stringify(value, null, 2);
}

function parseConfigValue(input: string) {
  const trimmed = input.trim();
  if (
    (trimmed.startsWith('{') && trimmed.endsWith('}')) ||
    (trimmed.startsWith('[') && trimmed.endsWith(']')) ||
    trimmed === 'true' ||
    trimmed === 'false'
  ) {
    return JSON.parse(trimmed);
  }

  if (!Number.isNaN(Number(trimmed)) && trimmed !== '') {
    return Number(trimmed);
  }

  return input;
}

export function ConfigsPage() {
  const user = useAuthStore((state) => state.user);
  const canWrite = user ? hasPermission(user, PERMISSION_KEYS.CONFIGS_WRITE) : false;
  const [configs, setConfigs] = useState<Record<string, EditableConfig[]>>({});
  const [saving, setSaving] = useState(false);

  const loadConfigs = async () => {
    const response = await api.get<GroupedConfigsResponse>('/admin/configs');
    const mapped = Object.entries(response.data).reduce<Record<string, EditableConfig[]>>(
      (accumulator, [group, items]) => {
        accumulator[group] = items.map((item) => ({
          ...item,
          serializedValue: stringifyConfigValue(item.value),
        }));
        return accumulator;
      },
      {},
    );
    setConfigs(mapped);
  };

  useEffect(() => {
    void loadConfigs();
  }, []);

  const flatConfigs = useMemo(() => Object.values(configs).flat(), [configs]);

  const saveAll = async () => {
    setSaving(true);
    try {
      await api.put(
        '/admin/configs',
        flatConfigs.map((item) => ({
          key: item.key,
          group: item.group,
          description: item.description,
          value: parseConfigValue(item.serializedValue),
        })),
      );
      await loadConfigs();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="page-stack">
      <section className="page-head split">
        <div>
          <div className="section-kicker">متن‌ها و تنظیمات</div>
          <h1>پیکربندی پویا بدون تغییر کد</h1>
          <p>
            متن‌های بات، پیام‌های سیستمی، دکمه‌ها، اهداف مصاحبه و سایر تنظیمات را
            از همین صفحه ویرایش کنید.
          </p>
        </div>
        <button className="primary-button" onClick={saveAll} disabled={saving || !canWrite}>
          <Save size={16} />
          {saving ? 'در حال ذخیره...' : 'ذخیره همه تنظیمات'}
        </button>
      </section>

      <div className="config-groups">
        {Object.entries(configs).map(([group, items]) => (
          <section className="panel" key={group}>
            <div className="panel-head">
              <div>
                <div className="section-kicker">{groupLabels[group] ?? group}</div>
                <h2>{groupLabels[group] ?? `تنظیمات ${group}`}</h2>
              </div>
            </div>

            <div className="config-list">
              {items.map((item) => (
                <label className="field" key={item.key}>
                  <span>{item.key}</span>
                  <small>{item.description ?? 'بدون توضیح'}</small>
                  <textarea
                    rows={typeof item.value === 'string' ? 4 : 10}
                    value={item.serializedValue}
                    onChange={(event) =>
                      canWrite
                        ? setConfigs((current) => ({
                            ...current,
                            [group]: current[group].map((configItem) =>
                              configItem.key === item.key
                                ? {
                                    ...configItem,
                                    serializedValue: event.target.value,
                                  }
                                : configItem,
                            ),
                          }))
                        : undefined
                    }
                    disabled={!canWrite}
                  />
                </label>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
