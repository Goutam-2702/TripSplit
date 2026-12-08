"use client";

import React from "react";
import { ArrowRight, ExternalLink, Train } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDuration } from "@/lib/utils";
import type { TrainServiceOption } from "@/lib/trips/travel-estimator";

interface TrainServicesPanelProps {
  fromName: string;
  toName: string;
  trainCount: number;
  services: TrainServiceOption[];
  irctcUrl: string;
  note: string;
  groupSize: number;
  selectedTrainNumber: string | null;
  onSelectTrain: (trainNumber: string) => void;
}

export function TrainServicesPanel({
  fromName,
  toName,
  trainCount,
  services,
  irctcUrl,
  note,
  groupSize,
  selectedTrainNumber,
  onSelectTrain,
}: TrainServicesPanelProps) {
  const activeTrain =
    services.find((s) => s.trainNumber === selectedTrainNumber) ?? services[0];

  return (
    <Card>
      <CardHeader className="flex-row flex-wrap items-center justify-between gap-3 border-b border-slate-100">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle className="flex items-center gap-2 text-lg">
              <Train className="h-5 w-5 text-blue-600" />
              Trains Between {fromName} &amp; {toName}
            </CardTitle>
            <Badge variant="blue" className="font-mono">
              {trainCount} Trains Found
            </Badge>
          </div>
          <p className="text-xs text-slate-500 mt-1">{note}</p>
        </div>
        <Button variant="accent" size="sm" asChild>
          <a href={irctcUrl} target="_blank" rel="noopener noreferrer">
            Book Ticket on IRCTC
            <ArrowRight className="h-4 w-4" />
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </Button>
      </CardHeader>

      <CardContent className="pt-5 space-y-5">
        {/* Train Selector Cards */}
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {services.map((srv) => {
            const isSelected = activeTrain?.trainNumber === srv.trainNumber;
            return (
              <button
                key={srv.trainNumber}
                type="button"
                aria-pressed={isSelected}
                onClick={() => onSelectTrain(srv.trainNumber)}
                className={`flex flex-col justify-between rounded-2xl border p-4 text-left transition cursor-pointer ${
                  isSelected
                    ? "border-blue-600 bg-blue-50/60 ring-2 ring-blue-500/20"
                    : "border-slate-200 bg-white hover:border-blue-300"
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="navy" className="font-mono">
                      #{srv.trainNumber}
                    </Badge>
                    <Badge variant="default">{srv.trainType}</Badge>
                  </div>
                  <h4 className="font-bold text-slate-900 text-sm">
                    {srv.trainName}
                  </h4>
                  <div className="flex items-center justify-between text-xs text-slate-600 font-mono">
                    <span>
                      {srv.departureTime} → {srv.arrivalTime}
                    </span>
                    <span className="font-sans text-slate-500">
                      {formatDuration(srv.durationMinutes)}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Runs: {srv.runsOn}
                  </p>
                </div>

                <div className="mt-3 flex flex-wrap gap-1.5 border-t border-slate-100 pt-2.5">
                  {srv.classes.map((c) => (
                    <span
                      key={c.code}
                      className={`rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                        c.availabilityStatus === "AVAILABLE"
                          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                          : c.availabilityStatus === "LIMITED"
                            ? "border-amber-200 bg-amber-50 text-amber-700"
                            : "border-rose-200 bg-rose-50 text-rose-700"
                      }`}
                    >
                      {c.code}: {c.seatsSummary}
                    </span>
                  ))}
                </div>
              </button>
            );
          })}
        </div>

        {/* Selected Train Detailed Class Availability & Pricing */}
        {activeTrain && (
          <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-blue-600">
                  Selected Train Ticket Availability
                </p>
                <h5 className="text-base font-extrabold text-slate-900">
                  #{activeTrain.trainNumber} — {activeTrain.trainName} (
                  {activeTrain.departureTime} → {activeTrain.arrivalTime})
                </h5>
              </div>
              <Button variant="accent" size="sm" asChild>
                <a href={irctcUrl} target="_blank" rel="noopener noreferrer">
                  Book #{activeTrain.trainNumber} on IRCTC
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </Button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[620px] text-left text-sm bg-white rounded-xl overflow-hidden border border-slate-200">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase tracking-wide text-slate-500">
                    <th className="py-2.5 px-3">Class</th>
                    <th className="py-2.5 px-3">Est. Ticket / Person</th>
                    <th className="py-2.5 px-3">
                      Group Total ({groupSize} travelers)
                    </th>
                    <th className="py-2.5 px-3">Ticket Availability</th>
                    <th className="py-2.5 px-3 text-right">Booking</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {activeTrain.classes.map((cls) => (
                    <tr key={cls.code} className="hover:bg-slate-50/80">
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-2">
                          <Badge variant="navy" className="font-mono">
                            {cls.code}
                          </Badge>
                          <span className="font-semibold text-slate-900">
                            {cls.name}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-3 font-mono font-bold text-slate-900">
                        ₹{cls.farePerPersonInr.toLocaleString("en-IN")}
                      </td>
                      <td className="py-3 px-3 font-mono text-slate-600">
                        ₹{cls.groupTotalInr.toLocaleString("en-IN")}
                      </td>
                      <td className="py-3 px-3">
                        <Badge
                          variant={
                            cls.availabilityStatus === "AVAILABLE"
                              ? "green"
                              : cls.availabilityStatus === "LIMITED"
                                ? "amber"
                                : "rose"
                          }
                          className="w-fit font-mono"
                        >
                          {cls.seatsSummary} · {cls.availabilityLabel}
                        </Badge>
                      </td>
                      <td className="py-3 px-3 text-right">
                        <a
                          href={irctcUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg border border-orange-200 bg-orange-50 px-2.5 py-1 text-xs font-semibold text-orange-700 hover:bg-orange-100"
                        >
                          IRCTC <ExternalLink className="h-3 w-3" />
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
