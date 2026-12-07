import { InlineAlert } from "@uvse/nativekit/components/feedback";
import { NKText } from "@uvse/nativekit/components/layouts";
import { useNativeKitTheme } from "@uvse/nativekit/providers";
import { Lexer, type Token, type Tokens } from "marked";
import { Fragment, useMemo, useState } from "react";
import { Linking, ScrollView, View } from "react-native";

/** Decode structure for display only. Consent always uses the original API tuple. */
export function LegalMarkdown({ content }: { content: string }) {
  const theme = useNativeKitTheme();
  const [linkFailed, setLinkFailed] = useState(false);
  const tokens = useMemo(() => {
    try {
      return Lexer.lex(content);
    } catch {
      return null;
    }
  }, [content]);

  function openLink(href: string) {
    setLinkFailed(false);
    void Linking.openURL(href).catch(() => setLinkFailed(true));
  }

  function inline(tokens: Token[]) {
    return tokens.map((token, index) => {
      let text;
      switch (token.type) {
        case "strong":
          text = <NKText style={{ fontWeight: "700" }}>{inline((token as Tokens.Strong).tokens)}</NKText>;
          break;
        case "em":
          text = <NKText style={{ fontStyle: "italic" }}>{inline((token as Tokens.Em).tokens)}</NKText>;
          break;
        case "del":
          text = <NKText style={{ textDecorationLine: "line-through" }}>{inline((token as Tokens.Del).tokens)}</NKText>;
          break;
        case "codespan":
          text = <NKText variant="mono">{(token as Tokens.Codespan).text}</NKText>;
          break;
        case "br":
          text = "\n";
          break;
        case "link": {
          const { href, tokens } = token as Tokens.Link;
          const label = inline(tokens);
          text = isLegalLink(href) ? (
            <NKText
              accessibilityRole="link"
              onPress={() => openLink(href)}
              style={{ color: theme.colors.onSecondary, textDecorationLine: "underline" }}
            >
              {label}
            </NKText>
          ) : label;
          break;
        }
        case "image":
        case "escape":
          text = (token as Tokens.Image | Tokens.Escape).text;
          break;
        case "text": {
          const value = token as Tokens.Text;
          text = value.tokens?.length ? inline(value.tokens) : value.text;
          break;
        }
        default:
          // Raw HTML and any unknown extension remain plain, inert text.
          text = token.raw;
      }
      return <Fragment key={index}>{text}</Fragment>;
    });
  }

  function tableRow(cells: Tokens.TableCell[], index: number, header = false) {
    return (
      <View key={index} role="row" style={{ flexDirection: "row" }}>
        {cells.map((cell, column) => (
          <View key={column} role={header ? "columnheader" : "cell"} style={{ width: 150, padding: 8, borderWidth: 1, borderColor: theme.colors.border, backgroundColor: header ? theme.colors.inset : undefined }}>
            <NKText variant={header ? "label" : "body"}>{inline(cell.tokens)}</NKText>
          </View>
        ))}
      </View>
    );
  }

  function blocks(tokens: Token[]) {
    return tokens.map((token, index) => {
      switch (token.type) {
        case "space":
        case "def":
          return null;
        case "heading": {
          const { depth, tokens } = token as Tokens.Heading;
          return <NKText key={index} accessibilityRole="header" variant={depth === 1 ? "title" : depth === 2 ? "heading" : "subtitle"}>{inline(tokens)}</NKText>;
        }
        case "paragraph":
        case "text": {
          const { text, tokens } = token as Tokens.Paragraph | Tokens.Text;
          return <NKText key={index}>{tokens?.length ? inline(tokens) : text}</NKText>;
        }
        case "list": {
          const { items, ordered, start } = token as Tokens.List;
          return (
            <View key={index} accessibilityRole="list" style={{ gap: 6 }}>
              {items.map((item, itemIndex) => (
                <View key={itemIndex} role="listitem" style={{ flexDirection: "row", gap: 8 }}>
                  <NKText variant="label">{ordered ? `${(typeof start === "number" ? start : 1) + itemIndex}.` : "•"}</NKText>
                  <View style={{ flex: 1, gap: 6 }}>{blocks(item.tokens)}</View>
                </View>
              ))}
            </View>
          );
        }
        case "table": {
          const { header, rows } = token as Tokens.Table;
          return (
            <ScrollView key={index} horizontal accessibilityLabel="Legal document table">
              <View role="grid">
                {tableRow(header, -1, true)}
                {rows.map((row, index) => tableRow(row, index))}
              </View>
            </ScrollView>
          );
        }
        case "blockquote":
          return <View key={index} style={{ gap: 8, paddingStart: 10, borderStartWidth: 2, borderColor: theme.colors.border }}>{blocks((token as Tokens.Blockquote).tokens)}</View>;
        case "code":
          return <NKText key={index} variant="mono">{(token as Tokens.Code).text}</NKText>;
        case "hr":
          return <View key={index} style={{ borderTopWidth: 1, borderColor: theme.colors.border }} />;
        default:
          return <NKText key={index}>{token.raw}</NKText>;
      }
    });
  }

  return (
    <View style={{ gap: 12 }}>
      {tokens ? blocks(tokens) : <NKText>{content}</NKText>}
      {linkFailed ? <InlineAlert tone="warning" message="This link could not be opened on this device." /> : null}
    </View>
  );
}

function isLegalLink(href: string) {
  if (/\s|%0[ad]/i.test(href)) return false;
  try {
    if (/^mailto:/i.test(href)) {
      // React Native's URL parser reads pathnames for HTTP(S) URLs only.
      const address = decodeURIComponent(href.slice(7).split("?")[0] ?? "");
      return /^[^\s@<>()[\];:,\\#]+@[a-z\d.-]+\.[a-z\d-]+$/i.test(address);
    }
    if (!/^https:\/\//i.test(href)) return false;
    const url = new URL(href);
    return url.protocol.toLowerCase() === "https:" && !!url.hostname && !url.username && !url.password;
  } catch {
    return false;
  }
}
