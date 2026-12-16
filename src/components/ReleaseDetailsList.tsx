import React from "react";
import { ReleaseDetails } from "types";
import { notNullish } from "utils/notNullish";

export default function ReleaseDetailsList({
  details,
}: {
  details: ReleaseDetails[];
}) {
  return (
    <>
      {details.map((detail, i) => {
        const validations = (detail.validations || []).filter(notNullish);
        const success = validations.filter((v) => v && v.isValid);
        const errors = validations.filter((v) => v && !v.isValid);
        return (
          <div key={i}>
            <div className="flex flex-row text-sm">
              <div className="mt-0.5  w-1/4 text-text-purple">
                {detail.name}:
              </div>
              <p className="w-3/4">{!detail.value ? "-" : detail.value}</p>
            </div>
            <div className="mt-1">
              {success.map((item, i) => (
                <div key={i} className="text-xs text-success-green">
                  <div>{item.message}</div>
                </div>
              ))}
              {errors.map((item, i) => (
                <div key={i} className="text-xs text-error-red">
                  <div>{item.message}</div>
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </>
  );
}
