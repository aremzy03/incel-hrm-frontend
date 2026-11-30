import ReactMarkdown from "react-markdown";
import rehypeSanitize, { defaultSchema, type Options } from "rehype-sanitize";
import remarkGfm from "remark-gfm";
import type { PluggableList } from "unified";

const hiddenTags = new Set(["img", "picture", "source"]);

const publicationSchema: Options = {
  ...defaultSchema,
  tagNames: (defaultSchema.tagNames ?? []).filter((tag) => !hiddenTags.has(tag)),
  strip: [...(defaultSchema.strip ?? []), "img", "picture", "source"],
};

const remarkPlugins: PluggableList = [remarkGfm];
const rehypePlugins: PluggableList = [[rehypeSanitize, publicationSchema]];

function omitNode<T extends { node?: unknown }>(props: T): Omit<T, "node"> {
  const rest = { ...props };
  delete rest.node;
  return rest;
}

export function PublicationBody({ body }: { body: string }) {
  if (!body.trim()) {
    return <p className="text-body-lg text-on-surface-variant">This publication has no text yet.</p>;
  }

  return (
    <div className="max-w-full space-y-5 break-words text-body-lg leading-relaxed text-on-surface selection:bg-primary-container/20 selection:text-on-surface">
      <ReactMarkdown
        remarkPlugins={remarkPlugins}
        rehypePlugins={rehypePlugins}
        disallowedElements={["img", "picture", "source"]}
        components={{
          h1: (props) => (
            <h2 {...omitNode(props)} className="text-title-sm font-semibold text-on-surface" />
          ),
          h2: (props) => (
            <h2 {...omitNode(props)} className="text-title-sm font-semibold text-on-surface" />
          ),
          h3: (props) => (
            <h3 {...omitNode(props)} className="text-body-lg font-semibold text-on-surface" />
          ),
          h4: (props) => (
            <h3 {...omitNode(props)} className="text-body-lg font-semibold text-on-surface" />
          ),
          h5: (props) => (
            <h3 {...omitNode(props)} className="text-body-lg font-semibold text-on-surface" />
          ),
          h6: (props) => (
            <h3 {...omitNode(props)} className="text-body-lg font-semibold text-on-surface" />
          ),
          p: (props) => <p {...omitNode(props)} />,
          ul: (props) => <ul {...omitNode(props)} className="list-disc space-y-2 pl-5" />,
          ol: (props) => <ol {...omitNode(props)} className="list-decimal space-y-2 pl-5" />,
          a: (props) => (
            <a
              {...omitNode(props)}
              className="font-medium text-primary underline decoration-primary/40 underline-offset-2"
              rel="noreferrer noopener"
            />
          ),
          blockquote: (props) => (
            <blockquote
              {...omitNode(props)}
              className="border-l-2 border-outline-variant pl-4 text-on-surface-variant"
            />
          ),
          hr: (props) => <hr {...omitNode(props)} className="border-outline-variant" />,
          pre: (props) => (
            <pre
              {...omitNode(props)}
              className="overflow-x-auto rounded-xl bg-surface-container-low p-4 font-data-table text-data-table text-on-surface [&_code]:bg-transparent [&_code]:p-0 [&_code]:text-inherit"
            />
          ),
          code: (props) => (
            <code
              {...omitNode(props)}
              className="rounded bg-surface-container-low px-1 font-data-table text-data-table"
            />
          ),
          table: (props) => (
            <div className="overflow-x-auto">
              <table {...omitNode(props)} className="w-full border-collapse text-body-md" />
            </div>
          ),
          th: (props) => (
            <th
              {...omitNode(props)}
              className="border border-outline-variant bg-surface-container-low px-3 py-2 text-left font-medium text-on-surface"
            />
          ),
          td: (props) => (
            <td
              {...omitNode(props)}
              className="border border-outline-variant px-3 py-2 text-left align-top text-on-surface"
            />
          ),
          input: (props) => (
            <input {...omitNode(props)} disabled className="mr-2 align-middle accent-primary" />
          ),
          img: () => null,
        }}
      >
        {body}
      </ReactMarkdown>
    </div>
  );
}
