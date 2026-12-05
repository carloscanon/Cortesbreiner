import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import {
  PROTECTED_TEMPLATES,
  StyleTemplate,
  StyleTokens,
  evaluateContrast
} from '@/lib/brainer-style-studio';

const DEFAULT_ACTIVE = PROTECTED_TEMPLATES[2]; // Bordeaux Luxury

async function getStudioState(supabaseAdmin: any) {
  const { data: cfg } = await supabaseAdmin
    .from('shop_settings')
    .select('id, rules_json')
    .limit(1)
    .maybeSingle();

  const rulesJson = cfg?.rules_json || {};
  const studio = rulesJson?.brainer_style_studio || null;
  return { cfgId: cfg?.id || null, rulesJson, studio };
}

export async function GET() {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!supabaseUrl || !supabaseServiceRoleKey) {
      return NextResponse.json({ ok: false, error: 'Configuración de servidor incompleta.' }, { status: 500 });
    }

    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false }
    });

    const { studio } = await getStudioState(supabaseAdmin);

    const customTemplates: StyleTemplate[] = studio?.customTemplates || [];
    const activeTemplateId: string = studio?.activeTemplateId || DEFAULT_ACTIVE.id;
    const activeTokens: StyleTokens = studio?.activeTokens || DEFAULT_ACTIVE.tokens;
    const versions: any[] = studio?.versions || [];

    return NextResponse.json({
      ok: true,
      activeTemplateId,
      activeTokens,
      templates: [...PROTECTED_TEMPLATES, ...customTemplates],
      versions
    });
  } catch (err: any) {
    return NextResponse.json({ ok: false, error: err.message || 'Error interno' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!supabaseUrl || !supabaseServiceRoleKey) {
      return NextResponse.json({ ok: false, error: 'Configuración de servidor incompleta.' }, { status: 500 });
    }

    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false }
    });

    const body = await req.json();
    const action = body?.action as 'publish' | 'save_copy' | 'restore_version';
    const tokens: StyleTokens = body?.tokens;
    const templateId: string = body?.templateId || 'custom';
    const templateName: string = body?.templateName || 'Plantilla Personalizada';
    const actor: string = body?.actor || 'Superadmin';

    const { cfgId, rulesJson, studio } = await getStudioState(supabaseAdmin);
    const customTemplates: StyleTemplate[] = studio?.customTemplates || [];
    const versions: any[] = studio?.versions || [];

    if (action === 'publish') {
      if (!tokens) {
        return NextResponse.json({ ok: false, error: 'Tokens de estilo requeridos.' }, { status: 400 });
      }
      const contrast = evaluateContrast(tokens);
      if (!contrast.isValidAA) {
        return NextResponse.json(
          {
            ok: false,
            error: `Publicación bloqueada por Smart Contrast Engine (WCAG 2.2 AA): ${contrast.warnings.join(' ')}`
          },
          { status: 422 }
        );
      }

      const newVersion = {
        versionId: `v${versions.length + 1}.0`,
        templateId,
        templateName,
        tokens,
        publishedBy: actor,
        publishedAt: new Date().toISOString()
      };

      const nextStudio = {
        ...studio,
        activeTemplateId: templateId,
        activeTokens: tokens,
        customTemplates,
        versions: [newVersion, ...versions].slice(0, 25)
      };

      if (cfgId) {
        await supabaseAdmin
          .from('shop_settings')
          .update({ rules_json: { ...rulesJson, brainer_style_studio: nextStudio } })
          .eq('id', cfgId);
      } else {
        await supabaseAdmin
          .from('shop_settings')
          .insert({ rules_json: { brainer_style_studio: nextStudio } });
      }

      return NextResponse.json({ ok: true, studio: nextStudio });
    }

    if (action === 'save_copy') {
      if (!tokens) {
        return NextResponse.json({ ok: false, error: 'Tokens requeridos.' }, { status: 400 });
      }
      const newTpl: StyleTemplate = {
        id: `custom-${Date.now()}`,
        name: templateName,
        description: 'Plantilla personalizada creada en Brainer Style Studio.',
        category: 'Personalizado',
        isProtected: false,
        version: '1.0.0',
        updatedAt: new Date().toISOString().slice(0, 10),
        tokens
      };
      const nextStudio = {
        ...studio,
        activeTemplateId: studio?.activeTemplateId || DEFAULT_ACTIVE.id,
        activeTokens: studio?.activeTokens || DEFAULT_ACTIVE.tokens,
        customTemplates: [newTpl, ...customTemplates],
        versions
      };
      if (cfgId) {
        await supabaseAdmin
          .from('shop_settings')
          .update({ rules_json: { ...rulesJson, brainer_style_studio: nextStudio } })
          .eq('id', cfgId);
      } else {
        await supabaseAdmin
          .from('shop_settings')
          .insert({ rules_json: { brainer_style_studio: nextStudio } });
      }
      return NextResponse.json({ ok: true, template: newTpl, studio: nextStudio });
    }

    if (action === 'restore_version') {
      const versionId = body?.versionId;
      const found = versions.find(v => v.versionId === versionId);
      if (!found) {
        return NextResponse.json({ ok: false, error: 'Versión no encontrada.' }, { status: 404 });
      }
      const nextStudio = {
        ...studio,
        activeTemplateId: found.templateId,
        activeTokens: found.tokens,
        customTemplates,
        versions
      };
      if (cfgId) {
        await supabaseAdmin
          .from('shop_settings')
          .update({ rules_json: { ...rulesJson, brainer_style_studio: nextStudio } })
          .eq('id', cfgId);
      } else {
        await supabaseAdmin
          .from('shop_settings')
          .insert({ rules_json: { brainer_style_studio: nextStudio } });
      }
      return NextResponse.json({ ok: true, studio: nextStudio });
    }

    return NextResponse.json({ ok: false, error: 'Acción no válida.' }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ ok: false, error: err.message || 'Error interno' }, { status: 500 });
  }
}
