import * as React from "react";
import {
  Body,
  Container,
  Head,
  Heading,
  Html,
  Preview,
  Section,
  Text,
} from "@react-email/components";

/** Every text arrives translated: the email is rendered after the request chose its language. */
export interface AuthCodeEmailProps {
  lang: string;
  otp: string;
  preview: string;
  heading: string;
  body: string;
  validity: string;
  notice: string;
}

export function AuthCodeEmail({
  lang,
  otp,
  preview,
  heading,
  body,
  validity,
  notice,
}: AuthCodeEmailProps) {
  return (
    <Html lang={lang}>
      <Head />
      <Preview>{preview}</Preview>
      <Body style={mainStyle}>
        <Container style={containerStyle}>
          <Heading style={headingStyle}>{heading}</Heading>
          <Text style={textStyle}>{body}</Text>
          <Section style={codeBoxStyle}>
            <Text style={codeStyle}>{otp}</Text>
          </Section>
          <Text style={textStyle}>{validity}</Text>
          <Text style={noticeStyle}>{notice}</Text>
        </Container>
      </Body>
    </Html>
  );
}

const mainStyle: React.CSSProperties = {
  backgroundColor: "#fafafa",
  fontFamily:
    "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, 'PingFang SC', 'Microsoft YaHei', sans-serif",
  padding: "24px 0",
};

const containerStyle: React.CSSProperties = {
  backgroundColor: "#ffffff",
  border: "1px solid #e5e5e5",
  borderRadius: "8px",
  margin: "0 auto",
  maxWidth: "480px",
  padding: "32px",
};

const headingStyle: React.CSSProperties = {
  color: "#0a0a0a",
  fontSize: "20px",
  fontWeight: "600",
  margin: "0 0 16px",
};

const textStyle: React.CSSProperties = {
  color: "#404040",
  fontSize: "14px",
  lineHeight: "22px",
  margin: "12px 0",
};

const codeBoxStyle: React.CSSProperties = {
  backgroundColor: "#f5f5f5",
  borderRadius: "8px",
  margin: "24px 0",
  padding: "16px",
  textAlign: "center",
};

const codeStyle: React.CSSProperties = {
  color: "#0a0a0a",
  fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
  fontSize: "28px",
  fontWeight: "600",
  letterSpacing: "6px",
  lineHeight: "36px",
  margin: "0",
};

const noticeStyle: React.CSSProperties = {
  color: "#737373",
  fontSize: "12px",
  lineHeight: "18px",
  margin: "24px 0 0",
};
