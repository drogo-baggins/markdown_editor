//! Markdown processing built on top of [comrak](https://crates.io/crates/comrak).
//!
//! The frontend WYSIWYG editor is the source of truth for editing, but the
//! Rust backend still needs to render Markdown to HTML for the live preview,
//! the HTML export and the print-to-PDF path. All of these share a single
//! comrak options profile so the rendered output stays consistent.
//!
//! # セキュリティ上の注意
//!
//! comrak は `unsafe: true` で Markdown 内の生 HTML を通過させるが、
//! 出力は必ず [ammonia] でサニタイズする。これにより `<script>`,
//! `<iframe>`, `onerror` 等の危険な要素・属性を除去し、XSS を防ぐ。
//! サニタイズは全経路（プレビュー、エクスポート、印刷）で一括して適用される。
//!
//! [ammonia]: https://crates.io/crates/ammonia

use comrak::{
    markdown_to_html,
    options::{Extension, ListStyleType, Options, Parse, Render},
};

/// Build the comrak options used across the whole application.
///
/// We enable the full GFM extension set (tables, task lists, strikethrough,
/// autolinks) plus a few extra niceties that editors are expected to support:
/// footnotes, header ids, superscript and math. Syntax highlighting is handled
/// by the frontend (highlight.js/lowlight), so comrak just emits plain
/// `<pre><code class="language-xxx">` blocks.
fn default_options() -> Options<'static> {
    Options {
        extension: Extension {
            strikethrough: true,
            table: true,
            autolink: true,
            tasklist: true,
            superscript: true,
            footnotes: true,
            inline_footnotes: true,
            header_id_prefix: Some(String::new()),
            math_dollars: true,
            // YAMLフロントマターを認識し、HTML出力から除外する。
            // プレビュー・エクスポート・印刷でフロントマターが
            // 表示されないようにする。
            front_matter_delimiter: Some("---".to_owned()),
            ..Default::default()
        },
        parse: Parse {
            smart: true,
            relaxed_tasklist_matching: true,
            ..Default::default()
        },
        render: Render {
            github_pre_lang: true,
            // unsafe: true は comrak に生 HTML を通過させるが、
            // 出力は sanitize_html() で必ずサニタイズされるため安全。
            // これにより、Markdown 内の正当な HTML（<div>, <span> 等）も
            // 許可しつつ、危険な要素（<script> 等）のみを除去できる。
            r#unsafe: true,
            prefer_fenced: true,
            tasklist_classes: true,
            list_style: ListStyleType::Dash,
            ..Default::default()
        },
    }
}

/// comrak の生 HTML 出力から、XSS に悪用される要素・属性を除去する。
///
/// 許可するタグ・属性は [ammonia] のデフォルト（一般的なコンテンツ向け）
/// に加え、Mermaid コードブロック用の `class` 属性と、KaTeX 数式用の
/// `data-math-style` 属性を追加で許可する。
///
/// [ammonia]: https://docs.rs/ammonia
fn sanitize_html(html: &str) -> String {
    ammonia::Builder::new()
        // class 属性を全タグで許可（comrak が task-list-item, footnote-ref,
        // language-xxx 等の class を広く生成するため）。イベントハンドラ
        // （onerror, onclick 等）は ammonia が常に除去するため安全。
        .add_generic_attributes(&["class", "data-math-style", "id", "role", "aria-describedby"])
        // pre タグの lang 属性（comrak の github_pre_lang 出力）を許可。
        .add_tag_attributes("pre", &["lang"])
        .add_tag_attributes("a", &["href", "title", "target"])
        .add_tag_attributes("img", &["src", "alt", "title", "width", "height"])
        .add_tag_attributes("input", &["type", "checked", "disabled"])
        // input タグ自体を許可（comrak のタスクリスト用チェックボックス）。
        .add_tags(&["input"])
        .add_tag_attributes("li", &["start"])
        // javascript: スキームのリンクを除去し、全リンクに rel を付与。
        .link_rel(Some("noopener noreferrer"))
        .clean(html)
        .to_string()
}

/// Render a Markdown string into HTML using the shared options profile,
/// then sanitize the output to remove any XSS vectors.
#[tauri::command]
pub fn render_markdown(markdown: String) -> String {
    let raw = markdown_to_html(&markdown, &default_options());
    sanitize_html(&raw)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn renders_basic_markdown() {
        let html = render_markdown("# Hello".to_string());
        assert!(html.contains("<h1"));
        assert!(html.contains("Hello"));
    }

    #[test]
    fn renders_gfm_table() {
        let md = "| a | b |\n| - | - |\n| 1 | 2 |\n";
        let html = render_markdown(md.to_string());
        assert!(html.contains("<table>"));
    }

    #[test]
    fn renders_task_list() {
        let md = "- [x] done\n- [ ] todo\n";
        let html = render_markdown(md.to_string());
        assert!(html.contains("checkbox") && html.contains("checked"));
    }

    #[test]
    fn renders_footnote() {
        let md = "Text[^1]\n\n[^1]: note\n";
        let html = render_markdown(md.to_string());
        assert!(html.contains("footnote"));
    }

    #[test]
    fn sanitizes_script_tags() {
        let md = "<script>alert(1)</script>";
        let html = render_markdown(md.to_string());
        assert!(!html.contains("<script"), "script tag should be removed: {html}");
    }

    #[test]
    fn sanitizes_onerror_handlers() {
        let md = r#"<img src="x" onerror="alert(1)">"#;
        let html = render_markdown(md.to_string());
        assert!(!html.contains("onerror"), "onerror should be removed: {html}");
    }

    #[test]
    fn sanitizes_javascript_links() {
        let md = r#"[click](javascript:alert(1))"#;
        let html = render_markdown(md.to_string());
        assert!(
            !html.contains("javascript:"),
            "javascript: scheme should be removed: {html}"
        );
    }

    #[test]
    fn preserves_safe_html() {
        let md = "<div class=\"note\">safe content</div>";
        let html = render_markdown(md.to_string());
        assert!(html.contains("safe content"), "safe content should remain: {html}");
    }

    #[test]
    fn preserves_mermaid_code_class() {
        let md = "```mermaid\ngraph TD\n  A --> B\n```";
        let html = render_markdown(md.to_string());
        // comrak は github_pre_lang で lang="mermaid" を出力する。
        assert!(
            html.contains("mermaid"),
            "mermaid marker should be preserved: {html}"
        );
    }
}
