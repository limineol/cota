import { Effect, Layer, Redacted } from "effect";
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http";
import { RequestReports } from "#02-application/interfaces/request-reports.ts";
import { tagOf } from "#03-domain/launch.ts";
import { HubFailed, HubUnreachable } from "#03-domain/machine.ts";
import { answerOf, quotaAnswerOf } from "./request-answers.ts";

/** The reports sent over HTTP from this process. */
export const layer: Layer.Layer<RequestReports> = Layer.effect(
  RequestReports,
  Effect.gen(function* () {
    const http = yield* HttpClient.HttpClient;
    const post = (
      url: string,
      key: Redacted.Redacted<string>,
      machine: string,
      body: string,
    ) =>
      Effect.gen(function* () {
        const response = yield* http
          .execute(
            HttpClientRequest.post(url).pipe(
              HttpClientRequest.setHeaders({
                "x-cota-key": Redacted.value(key),
                "x-cota-machine": tagOf(machine),
              }),
              HttpClientRequest.bodyText(body, "application/json"),
            ),
          )
          .pipe(
            // A redirect is answered as its status, never followed: the
            // hub key and the body go to the hub and nowhere else.
            Effect.provideService(FetchHttpClient.RequestInit, {
              redirect: "manual",
            }),
            Effect.mapError((error) =>
              error.reason._tag === "TransportError"
                ? new HubUnreachable()
                : new HubFailed({}),
            ),
          );
        const text = yield* response.text.pipe(
          Effect.mapError(() => new HubUnreachable()),
        );
        return { status: response.status, text };
      });
    return RequestReports.of({
      send: Effect.fn("RequestReports.send")(
        function* (hub, key, machine, body) {
          const { status, text } = yield* post(
            `${hub}/api/reported-requests`,
            key,
            machine,
            body,
          );
          const answer = answerOf(status, text);
          return "_tag" in answer ? yield* answer : answer;
        },
      ),
      sendQuota: Effect.fn("RequestReports.sendQuota")(
        function* (hub, key, machine, body) {
          const { status, text } = yield* post(
            `${hub}/api/reported-quota`,
            key,
            machine,
            body,
          );
          const answer = quotaAnswerOf(status, text);
          if (answer !== undefined) return yield* answer;
        },
      ),
    });
  }),
).pipe(Layer.provide(FetchHttpClient.layer));
